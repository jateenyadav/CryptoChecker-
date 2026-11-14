// CryptoChecker API.
//   publicRoutes: market data (CoinGecko through the cache) + the push public key. No database needed.
//   appRoutes:    watchlist, portfolio, alerts, push subscriptions, guest sync, AI. Need an account.

import express from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { route, parse, ApiError } from './lib/http.js';
import { CURRENCIES, OHLC_DAYS, slimCoin } from './market.js';
import { models, watchView, holdingView, alertView } from './models.js';
import { agentTools, AGENT_SYSTEM, askInput, tableFrom, valueHoldings, portfolioMetrics, checkupSchema, CHECKUP_SYSTEM, checkupPrompt, DISCLAIMER, requireAi } from './agent.js';

export const BIG_BODY = [];
const MAX = { watch: 100, holdings: 100, alerts: 50, push: 5 };

/* ---------- validation ---------- */
const coinId = z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{0,99}$/, 'Unknown coin id.');
const currency = z.enum(CURRENCIES).default('usd');
// Only CoinGecko image hosts (or our own placeholder): the app never loads an image URL a client made up.
const image = z.string().max(400).optional().default('').transform((u) => (/^https:\/\/(coin-images|assets)\.coingecko\.com\//.test(u) || u === '/coin.svg' ? u : ''));
const coinRef = z.object({ id: coinId, symbol: z.string().trim().max(20).default(''), name: z.string().trim().max(100).default(''), image });
const idList = z.string().max(4000).optional().transform((s) => (s ? [...new Set(s.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean))] : []))
  .refine((ids) => ids.length <= 250 && ids.every((x) => /^[a-z0-9][a-z0-9-]{0,99}$/.test(x)), 'Bad coin id list.');

const marketsQuery = z.object({
  currency,
  page: z.coerce.number().int().min(1).max(20).default(1),
  perPage: z.coerce.number().int().min(1).max(250).default(50),
  order: z.enum(['market_cap_desc', 'volume_desc']).default('market_cap_desc'),
  ids: idList,
});
const chartQuery = z.object({ currency, days: z.coerce.number().int().refine((d) => OHLC_DAYS.includes(d), 'days must be 1, 7, 14, 30, 90, 180 or 365').default(7) });

/* ---------- demo data ---------- */
const img = (n, slug) => `https://coin-images.coingecko.com/coins/images/${n}/large/${slug}.png`;
const DEMO = {
  watch: [
    { coinId: 'bitcoin', symbol: 'btc', name: 'Bitcoin', image: img(1, 'bitcoin') },
    { coinId: 'ethereum', symbol: 'eth', name: 'Ethereum', image: img(279, 'ethereum') },
    { coinId: 'solana', symbol: 'sol', name: 'Solana', image: img(4128, 'solana') },
  ],
  holdings: [
    { coinId: 'bitcoin', symbol: 'btc', name: 'Bitcoin', image: img(1, 'bitcoin'), amount: 0.12 },
    { coinId: 'ethereum', symbol: 'eth', name: 'Ethereum', image: img(279, 'ethereum'), amount: 1.8 },
    { coinId: 'solana', symbol: 'sol', name: 'Solana', image: img(4128, 'solana'), amount: 25 },
    { coinId: 'dogecoin', symbol: 'doge', name: 'Dogecoin', image: img(5, 'dogecoin'), amount: 4000 },
  ],
  alerts: [
    { coinId: 'bitcoin', symbol: 'btc', name: 'Bitcoin', image: img(1, 'bitcoin'), direction: 'above', target: 150000, currency: 'usd' },
    { coinId: 'ethereum', symbol: 'eth', name: 'Ethereum', image: img(279, 'ethereum'), direction: 'below', target: 1500, currency: 'usd' },
  ],
};

export async function seedDemo(user) {
  const userId = String(user._id);
  const { Watch, Holding, Alert } = models();
  await Watch.insertMany(DEMO.watch.map((d) => ({ ...d, userId })));
  await Holding.insertMany(DEMO.holdings.map((d) => ({ ...d, userId })));
  await Alert.insertMany(DEMO.alerts.map((d) => ({ ...d, userId })));
}

export async function deleteUserData(userId) {
  const { Watch, Holding, Alert, PushSub } = models();
  const filter = { userId: String(userId) };
  await Promise.all([Watch.deleteMany(filter), Holding.deleteMany(filter), Alert.deleteMany(filter), PushSub.deleteMany(filter)]);
}

/* ---------- public ---------- */
export function publicRoutes({ market, push }) {
  const r = express.Router();
  const json = (fn) => route(async (req, res) => {
    res.set('Cache-Control', 'public, max-age=30');
    res.json(await fn(req));
  });

  r.get('/markets', json((req) => market.markets(parse(marketsQuery, req.query))));
  r.get('/global', json(() => market.global()));
  r.get('/trending', json(() => market.trending()));
  r.get('/search', json((req) => {
    const q = parse(z.object({ q: z.string().trim().max(60).default('') }), req.query).q;
    return q ? market.search(q) : { coins: [] };
  }));
  r.get('/simple-price', json((req) => {
    const { ids, currency: cur } = parse(z.object({ ids: idList, currency }), req.query);
    return ids.length ? market.price(ids, cur) : {};
  }));
  r.get('/coins/:id', json(async (req) => slimCoin(await market.coin(parse(coinId, req.params.id)))));
  r.get('/coins/:id/chart', json((req) => market.chart(parse(coinId, req.params.id), parse(chartQuery, req.query))));
  r.get('/coins/:id/ohlc', json((req) => market.ohlc(parse(coinId, req.params.id), parse(chartQuery, req.query))));

  // The browser needs the VAPID public key to subscribe. 404 = push is switched off (no keys set).
  r.get('/push/key', (_req, res) => (push ? res.json({ publicKey: push.publicKey }) : res.status(404).json({ error: 'Push alerts switch on soon.', code: 'push_off' })));
  return r;
}

/* ---------- signed-in ---------- */
export function appRoutes({ ai, aiQuota, requireUser, market, push }) {
  const r = express.Router();
  const { Watch, Holding, Alert, PushSub } = models();
  const uid = (req) => String(req.user._id);
  const holdingsOf = async (userId) => (await Holding.find({ userId }).sort({ createdAt: 1 }).lean()).map(holdingView);

  /* watchlist */
  r.get('/watchlist', requireUser, route(async (req, res) => {
    res.json({ watchlist: (await Watch.find({ userId: uid(req) }).sort({ createdAt: 1 }).lean()).map(watchView) });
  }));
  r.post('/watchlist', requireUser, route(async (req, res) => {
    const c = parse(coinRef, req.body);
    if (await Watch.countDocuments({ userId: uid(req) }) >= MAX.watch) throw new ApiError(403, `Your watchlist can hold ${MAX.watch} coins.`);
    const doc = await Watch.findOneAndUpdate({ userId: uid(req), coinId: c.id }, { $set: { symbol: c.symbol, name: c.name, image: c.image } }, { upsert: true, returnDocument: 'after', lean: true });
    res.status(201).json({ item: watchView(doc) });
  }));
  r.delete('/watchlist/:coinId', requireUser, route(async (req, res) => {
    await Watch.deleteOne({ userId: uid(req), coinId: parse(coinId, req.params.coinId) });
    res.json({ ok: true });
  }));

  /* portfolio */
  r.get('/portfolio', requireUser, route(async (req, res) => res.json({ holdings: await holdingsOf(uid(req)) })));
  r.post('/portfolio', requireUser, route(async (req, res) => {
    const { coin, amount } = parse(z.object({ coin: coinRef, amount: z.coerce.number().min(0).max(1e15) }), req.body);
    const userId = uid(req);
    if (amount === 0) { await Holding.deleteOne({ userId, coinId: coin.id }); return res.json({ ok: true, removed: true }); }
    const exists = await Holding.exists({ userId, coinId: coin.id });
    if (!exists && await Holding.countDocuments({ userId }) >= MAX.holdings) throw new ApiError(403, `A portfolio can hold ${MAX.holdings} coins.`);
    const doc = await Holding.findOneAndUpdate({ userId, coinId: coin.id }, { $set: { symbol: coin.symbol, name: coin.name, image: coin.image, amount } }, { upsert: true, returnDocument: 'after', lean: true });
    res.status(201).json({ holding: holdingView(doc) });
  }));
  r.delete('/portfolio/:coinId', requireUser, route(async (req, res) => {
    await Holding.deleteOne({ userId: uid(req), coinId: parse(coinId, req.params.coinId) });
    res.json({ ok: true });
  }));

  /* guest data → account, after sign-in. The account wins where both have the same coin. */
  r.post('/sync', requireUser, route(async (req, res) => {
    const body = parse(z.object({
      watchlist: z.array(coinRef).max(MAX.watch).default([]),
      portfolio: z.array(z.object({ coin: coinRef, amount: z.coerce.number().positive().max(1e15) })).max(MAX.holdings).default([]),
    }), req.body);
    const userId = uid(req);
    let added = 0;
    const room = async (M, max) => max - (await M.countDocuments({ userId }));
    let watchRoom = await room(Watch, MAX.watch);
    for (const c of body.watchlist) {
      if (watchRoom <= 0) break;
      const out = await Watch.updateOne({ userId, coinId: c.id }, { $setOnInsert: { symbol: c.symbol, name: c.name, image: c.image } }, { upsert: true });
      if (out.upsertedCount) { added++; watchRoom--; }
    }
    let holdRoom = await room(Holding, MAX.holdings);
    for (const { coin, amount } of body.portfolio) {
      if (holdRoom <= 0) break;
      const out = await Holding.updateOne({ userId, coinId: coin.id }, { $setOnInsert: { symbol: coin.symbol, name: coin.name, image: coin.image, amount } }, { upsert: true });
      if (out.upsertedCount) { added++; holdRoom--; }
    }
    res.json({ added });
  }));

  /* alerts */
  r.get('/alerts', requireUser, route(async (req, res) => {
    res.json({ alerts: (await Alert.find({ userId: uid(req) }).sort({ createdAt: -1 }).lean()).map(alertView), push: Boolean(push) });
  }));
  r.post('/alerts', requireUser, route(async (req, res) => {
    const body = parse(z.object({ coin: coinRef, direction: z.enum(['above', 'below']), target: z.coerce.number().positive().max(1e12), currency }), req.body);
    const userId = uid(req);
    if (await Alert.countDocuments({ userId }) >= MAX.alerts) throw new ApiError(403, `You can have up to ${MAX.alerts} alerts.`);
    const doc = await Alert.create({ userId, coinId: body.coin.id, symbol: body.coin.symbol, name: body.coin.name, image: body.coin.image, direction: body.direction, target: body.target, currency: body.currency });
    res.status(201).json({ alert: alertView(doc) });
  }));
  r.post('/alerts/:id/rearm', requireUser, route(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(404, 'Not found.');
    const doc = await Alert.findOneAndUpdate({ _id: req.params.id, userId: uid(req) }, { $set: { triggeredAt: null, triggeredPrice: null, pushedAt: null } }, { returnDocument: 'after', lean: true });
    if (!doc) throw new ApiError(404, 'Not found.');
    res.json({ alert: alertView(doc) });
  }));
  r.delete('/alerts/:id', requireUser, route(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(404, 'Not found.');
    const out = await Alert.deleteOne({ _id: req.params.id, userId: uid(req) });
    if (!out.deletedCount) throw new ApiError(404, 'Not found.');
    res.json({ ok: true });
  }));

  /* web push subscriptions */
  const subInput = z.object({ endpoint: z.string().url().max(1000).refine((u) => u.startsWith('https://'), 'Push endpoint must be https.'), keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(4).max(100) }) });
  r.post('/push/subscribe', requireUser, route(async (req, res) => {
    if (!push) throw new ApiError(503, 'Push alerts switch on soon.', { code: 'push_off' });
    const sub = parse(subInput, req.body);
    const userId = uid(req);
    if (await PushSub.countDocuments({ userId }) >= MAX.push) {
      const oldest = await PushSub.findOne({ userId }).sort({ createdAt: 1 }).select('_id').lean();
      if (oldest) await PushSub.deleteOne({ _id: oldest._id });
    }
    await PushSub.updateOne({ endpoint: sub.endpoint }, { $set: { userId, keys: sub.keys } }, { upsert: true });
    res.status(201).json({ ok: true });
  }));
  r.post('/push/unsubscribe', requireUser, route(async (req, res) => {
    const { endpoint } = parse(z.object({ endpoint: z.string().max(1000) }), req.body);
    await PushSub.deleteOne({ userId: uid(req), endpoint });
    res.json({ ok: true });
  }));

  /* AI: Ask CryptoChecker (agent with tools) */
  r.post('/ai/ask', requireUser, route(async (req, res) => {
    requireAi(ai);
    const { question, currency: cur, history } = parse(askInput, req.body);
    const quota = await aiQuota(req.user);
    const userId = uid(req);
    const out = await ai.agent({
      label: 'ask',
      system: AGENT_SYSTEM,
      messages: [...history, { role: 'user', content: question }],
      tools: agentTools,
      maxSteps: 3,
      ctx: { market, currency: cur, holdings: () => holdingsOf(userId) },
    });
    const table = tableFrom(out.steps);
    res.json({
      text: out.text || (table ? 'Here is what the live data shows.' : 'I could not find data for that.'),
      table,
      tools: out.steps.map((s) => ({ tool: s.tool, args: s.args, error: s.result?.error || null })),
      disclaimer: DISCLAIMER,
      remaining: quota.remaining,
    });
  }));

  /* AI: portfolio check-up. Metrics are computed here; the model explains them in zod-checked JSON. */
  r.post('/ai/portfolio-checkup', requireUser, route(async (req, res) => {
    requireAi(ai);
    const { currency: cur } = parse(z.object({ currency }), req.body || {});
    const holdings = await holdingsOf(uid(req));
    if (!holdings.length) throw new ApiError(400, 'Add a coin to your portfolio first.');
    const { rows } = await valueHoldings(market, holdings, cur);
    const metrics = portfolioMetrics(rows);
    if (!metrics) throw new ApiError(400, 'Prices for your coins are not available right now.');
    const quota = await aiQuota(req.user);
    const review = await ai.json(checkupSchema, { label: 'checkup', system: CHECKUP_SYSTEM, prompt: checkupPrompt(rows, metrics, cur), maxTokens: 700, cacheTtlMs: 15 * 60000 });
    res.json({ metrics, review, disclaimer: DISCLAIMER, remaining: quota.remaining });
  }));

  return r;
}
