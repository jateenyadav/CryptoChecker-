// Express app used both locally (server/dev.js) and on Netlify (netlify/functions/api.mjs).
// Same shape as app-starter, with one change: market data and /health are public and run with no
// database at all, so the site works before MONGODB_URI or any AI key exists.

import express from 'express';
import cookieParser from 'cookie-parser';
import { z } from 'zod';
import { createAi, AiUnavailableError } from './lib/ai.js';
import { createAuthService, cookieConfig, authMiddleware, originCheck } from './lib/auth.js';
import { connectDb, mongoAuthStores, mongoCounterStore, mongoCache } from './lib/db.js';
import { rateLimit, enforceLimit, dayKey, memoryCounterStore } from './lib/limits.js';
import { route, parse, errorHandler, log, ApiError } from './lib/http.js';
import { createMarket } from './market.js';
import { pushConfig } from './alerts.js';
import { publicRoutes, appRoutes, seedDemo, deleteUserData, BIG_BODY } from './routes.js';

export const APP = { slug: 'cryptochecker', name: 'CryptoChecker' };
// Every app keeps its own database on the shared cluster (never the one named in the URI).
process.env.MONGODB_DB ||= APP.slug;
// Gemini 2.5 Flash "thinking" is too slow for Netlify's ~10 s limit; off unless set.
process.env.GEMINI_REASONING_EFFORT ||= 'none';

const credentials = z.object({ email: z.string().trim().email().max(200), password: z.string().min(8).max(200) });
const registration = credentials.extend({ name: z.string().trim().min(1).max(80) });

/** Mongo-backed cache that connects on first use; null when no database is configured. */
export function sharedCache(db, enabled) {
  if (!enabled) return null;
  const mongo = mongoCache();
  return {
    get: async (k) => { await db(); return mongo.get(k); },
    set: async (k, v, ttl) => { await db(); return mongo.set(k, v, ttl); },
  };
}

/**
 * @param {object} [opts]
 * @param {ReturnType<typeof createAi>} [opts.ai]
 * @param {{hit: Function}} [opts.counters]
 * @param {() => Promise<unknown>} [opts.db]  connect before handling a request
 * @param {boolean} [opts.dbConfigured]  defaults to Boolean(MONGODB_URI)
 * @param {ReturnType<typeof createMarket>} [opts.market]
 * @param {ReturnType<typeof pushConfig>} [opts.push]
 * @param {{aiPerDay?: number}} [opts.limits]
 */
export function createApp({ ai, counters, db = () => connectDb(), dbConfigured = Boolean(process.env.MONGODB_URI), market, push = pushConfig(), limits = {} } = {}) {
  const cache = sharedCache(db, dbConfigured);
  ai ??= createAi({ budgetMs: Number(process.env.AI_BUDGET_MS || 8000), cache: cache ?? undefined, log, appName: APP.name });
  market ??= createMarket({ shared: cache });
  counters ??= dbConfigured ? mongoCounterStore() : memoryCounterStore();
  const aiPerDay = limits.aiPerDay ?? Number(process.env.AI_PER_DAY || 60);

  const { users, sessions } = mongoAuthStores();
  const auth = createAuthService({
    users,
    sessions,
    demo: { name: 'Demo visitor', hours: 24, seed: seedDemo },
    onDeleteUser: deleteUserData,
  });
  const cookie = cookieConfig(APP.slug);
  const { requireUser, optionalUser } = authMiddleware(auth, cookie);

  /** Per-user daily AI cap. Call before every AI request. */
  const aiQuota = (user) => enforceLimit(counters, `ai:${user._id}:${dayKey()}`, aiPerDay, 86400000, `You've used today's ${aiPerDay} free AI requests. Come back tomorrow.`);

  const api = express.Router();
  const smallJson = express.json({ limit: process.env.JSON_LIMIT || '100kb' });
  api.use((req, res, next) => (BIG_BODY.includes(req.path) ? next() : smallJson(req, res, next)));
  api.use(cookieParser());
  api.use(originCheck((process.env.WEB_ORIGINS || '').split(',').filter(Boolean)));

  api.get('/health', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, app: APP.slug, db: dbConfigured, ai: ai.status().providers.map((p) => p.name), push: Boolean(push), market: 'coingecko' });
  });

  // Public: market data. Per-instance memory limiter (no DB round trip) keeps one client from draining the free API.
  api.use(rateLimit(memoryCounterStore(), { name: 'market', limit: Number(process.env.MARKET_PER_MIN || 120), windowMs: 60000 }), publicRoutes({ market, push }));

  // Everything below needs the database.
  api.use(route(async (_req, _res, next) => {
    if (!dbConfigured) throw new ApiError(503, 'Accounts switch on soon. Your watchlist and portfolio are saved in this browser for now.', { code: 'db_off' });
    try {
      await db();
    } catch (err) {
      log('error', { msg: 'database unavailable', detail: String(err?.message || err).slice(0, 200) });
      throw new ApiError(503, 'The database is not reachable right now. Please try again soon.');
    }
    next();
  }));

  const authLimit = rateLimit(counters, { name: 'auth', limit: 20, windowMs: 15 * 60000 });
  const send = (res, session, status = 200) => { cookie.set(res, session); res.status(status).json({ user: session.user }); };

  api.post('/auth/register', authLimit, route(async (req, res) => send(res, await auth.register(parse(registration, req.body)), 201)));
  api.post('/auth/login', authLimit, route(async (req, res) => send(res, await auth.login(parse(credentials, req.body)))));
  api.post('/auth/demo', rateLimit(counters, { name: 'demo', limit: 10, windowMs: 60 * 60000 }), route(async (_req, res) => send(res, await auth.demo(), 201)));
  api.post('/auth/logout', route(async (req, res) => { await auth.logout(cookie.read(req)); cookie.clear(res); res.json({ ok: true }); }));
  // 200 with user:null when signed out, so a logged-out page load doesn't log a 401 in the console.
  api.get('/auth/me', optionalUser, (req, res) => res.json({ user: req.user ? { id: String(req.user._id), name: req.user.name, demo: Boolean(req.user.demo), email: req.user.demo ? null : req.user.email } : null }));
  api.delete('/auth/account', requireUser, route(async (req, res) => {
    await auth.deleteAccount(req.user, req.body?.password);
    cookie.clear(res);
    res.json({ ok: true });
  }));

  api.use(appRoutes({ ai, aiQuota, requireUser, optionalUser, counters, market, push }));

  api.use((_req, res) => res.status(404).json({ error: 'Not found.' }));
  // The kit's AI error carries status 503 but is not an ApiError: give it the same friendly answer.
  api.use((err, _req, _res, next) => next(err instanceof AiUnavailableError ? new ApiError(503, err.message, { code: 'ai_busy' }) : err));
  api.use(errorHandler);

  const app = express();
  app.disable('x-powered-by');
  // On Netlify, `/api/*` is rewritten to the function; serverless-http may see either path.
  app.use(['/api', '/.netlify/functions/api'], api);
  return app;
}
