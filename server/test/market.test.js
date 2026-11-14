import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { fixtureFetch } from '../dev/market-fixture.mjs';
import { createAi } from '../lib/ai.js';
import { createMarket } from '../market.js';
import { createApp } from '../app.js';

// No database and no AI: exactly how the live site runs before any keys exist.
const noDbApp = (market) => createApp({ ai: createAi({ providers: [] }), market, dbConfigured: false, db: () => Promise.reject(new Error('no db')), push: null });

test('market data works with no database and no AI', async () => {
  const f = fixtureFetch();
  const app = noDbApp(createMarket({ fetch: f }));
  const health = await request(app).get('/api/health').expect(200);
  assert.equal(health.body.db, false);
  assert.deepEqual(health.body.ai, []);
  const res = await request(app).get('/api/markets?currency=usd&perPage=50').expect(200);
  assert.equal(res.body.length, 50);
  assert.equal(res.body[0].id, 'bitcoin');
  assert.ok(res.body[0].sparkline_in_7d.price.length > 100);
  await request(app).get('/api/global').expect(200);
  await request(app).get('/api/trending').expect(200);
  const ohlc = await request(app).get('/api/coins/bitcoin/ohlc?days=7').expect(200);
  assert.equal(ohlc.body[0].length, 5);
  const coin = await request(app).get('/api/coins/ethereum').expect(200);
  assert.equal(coin.body.name, 'Ethereum');
  assert.ok(coin.body.market_data.current_price.inr > 0);
});

test('account routes say "switch on soon" (503 db_off) instead of crashing', async () => {
  const app = noDbApp(createMarket({ fetch: fixtureFetch() }));
  const res = await request(app).get('/api/auth/me').expect(503);
  assert.equal(res.body.code, 'db_off');
  await request(app).post('/api/auth/demo').send({}).expect(503);
});

test('repeat requests are served from the cache (one upstream call)', async () => {
  const f = fixtureFetch();
  const market = createMarket({ fetch: f });
  const app = noDbApp(market);
  await Promise.all([1, 2, 3].map(() => request(app).get('/api/markets?perPage=10').expect(200)));
  await request(app).get('/api/markets?perPage=10').expect(200);
  assert.equal(f.calls.filter((p) => p === '/coins/markets').length, 1);
  assert.ok(market.stats().memoryHits >= 1);
});

test('a second-level (Mongo-style) cache is used across instances', async () => {
  const store = new Map();
  const shared = { get: async (k) => store.get(k) ?? null, set: async (k, v) => { store.set(k, v); } };
  const f1 = fixtureFetch();
  await createMarket({ fetch: f1, shared }).global();
  const f2 = fixtureFetch();
  const second = createMarket({ fetch: f2, shared });
  await second.global();
  assert.equal(f2.calls.length, 0);
  assert.equal(second.stats().sharedHits, 1);
});

test('CoinGecko 429 → stale copy if we have one, else a friendly 503', async () => {
  let fail = false;
  const base = fixtureFetch();
  const flaky = async (url, init) => (fail ? new Response('{}', { status: 429 }) : base(url, init));
  const market = createMarket({ fetch: flaky, ttl: { global: 1, trending: 1 } });
  const first = await market.global();
  await new Promise((ok) => setTimeout(ok, 10)); // fresh copy expires, stale copy stays
  fail = true;
  assert.deepEqual(await market.global(), first);
  assert.equal(market.stats().staleServed, 1);
  await assert.rejects(market.trending(), (e) => e.status === 503 && /busy/.test(e.message));
});

test('input is validated', async () => {
  const app = noDbApp(createMarket({ fetch: fixtureFetch() }));
  await request(app).get('/api/markets?currency=xyz').expect(400);
  await request(app).get('/api/markets?perPage=5000').expect(400);
  await request(app).get('/api/coins/bitcoin/ohlc?days=3').expect(400);
  await request(app).get('/api/coins/Bad!Id').expect(400);
  await request(app).get('/api/coins/not-a-coin').expect(404);
});

test('coin detail is trimmed to the fields the app shows', async () => {
  const app = noDbApp(createMarket({ fetch: fixtureFetch() }));
  const res = await request(app).get('/api/coins/bitcoin').expect(200);
  assert.deepEqual(Object.keys(res.body.market_data.current_price).sort(), ['aud', 'cad', 'eur', 'gbp', 'inr', 'jpy', 'usd']);
  assert.ok(JSON.stringify(res.body).length < 20000);
});
