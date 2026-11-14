import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { startFakeAi } from '../dev/fake-ai.mjs';
import { fakeToolFetch } from '../dev/fake-tools.mjs';
import fixtures from '../dev/fixtures.mjs';
import { fixtureFetch } from '../dev/market-fixture.mjs';
import { createAi, providersFromEnv } from '../lib/ai.js';
import { memoryCounterStore } from '../lib/limits.js';
import { connectDb } from '../lib/db.js';
import { createMarket } from '../market.js';
import { createApp, sharedCache } from '../app.js';

let mem, fake, app, market;

before(async () => {
  mem = await MongoMemoryServer.create();
  fake = await startFakeAi({ fixtures });
  const ai = createAi({ providers: providersFromEnv({ GROQ_API_KEY: 'x', GROQ_BASE_URL: fake.url }), fetch: fakeToolFetch() });
  const db = () => connectDb(mem.getUri(), 'cryptochecker-test');
  market = createMarket({ fetch: fixtureFetch(), shared: sharedCache(db, true) });
  app = createApp({ ai, market, counters: memoryCounterStore(), db, dbConfigured: true, push: null, limits: { aiPerDay: 4 } });
});
after(async () => { await mongoose.disconnect(); await mem.stop(); await fake.close(); });

test('health is public and reports db / ai / push', async () => {
  const res = await request(app).get('/api/health').expect(200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.app, 'cryptochecker');
  assert.equal(res.body.db, true);
  assert.deepEqual(res.body.ai, ['groq']);
  assert.equal(res.body.push, false);
});

test('the Netlify function path works too', async () => {
  await request(app).get('/.netlify/functions/api/health').expect(200);
});

test('lists need a login', async () => {
  await request(app).get('/api/watchlist').expect(401);
  await request(app).post('/api/ai/ask').send({ question: 'hello there' }).expect(401);
});

test('demo account is seeded with a watchlist, portfolio and alerts', async () => {
  const agent = request.agent(app);
  const demo = await agent.post('/api/auth/demo').send({}).expect(201);
  assert.equal(demo.body.user.demo, true);
  assert.equal((await agent.get('/api/watchlist').expect(200)).body.watchlist.length, 3);
  assert.equal((await agent.get('/api/portfolio').expect(200)).body.holdings.length, 4);
  const alerts = (await agent.get('/api/alerts').expect(200)).body;
  assert.equal(alerts.alerts.length, 2);
  assert.equal(alerts.push, false);
});

test('watchlist add / duplicate / remove; image URLs from other hosts are dropped', async () => {
  const agent = request.agent(app);
  await agent.post('/api/auth/register').send({ name: 'Asha', email: 'asha@example.com', password: 'longpassword' }).expect(201);
  await agent.post('/api/watchlist').send({ id: 'bitcoin', symbol: 'btc', name: 'Bitcoin', image: 'https://evil.example/x.png' }).expect(201);
  await agent.post('/api/watchlist').send({ id: 'bitcoin', symbol: 'btc', name: 'Bitcoin' }).expect(201);
  let list = (await agent.get('/api/watchlist')).body.watchlist;
  assert.equal(list.length, 1);
  assert.equal(list[0].image, '');
  await agent.post('/api/watchlist').send({ id: '../etc/passwd' }).expect(400);
  await agent.delete('/api/watchlist/bitcoin').expect(200);
  list = (await agent.get('/api/watchlist')).body.watchlist;
  assert.equal(list.length, 0);
});

test('guest sync merges into the account and the account wins on conflicts', async () => {
  const agent = request.agent(app);
  await agent.post('/api/auth/register').send({ name: 'Ravi', email: 'ravi@example.com', password: 'longpassword' }).expect(201);
  await agent.post('/api/portfolio').send({ coin: { id: 'bitcoin', symbol: 'btc', name: 'Bitcoin' }, amount: 2 }).expect(201);
  const sync = await agent.post('/api/sync').send({
    watchlist: [{ id: 'solana', symbol: 'sol', name: 'Solana' }, { id: 'ethereum', symbol: 'eth', name: 'Ethereum' }],
    portfolio: [{ coin: { id: 'bitcoin', symbol: 'btc', name: 'Bitcoin' }, amount: 99 }, { coin: { id: 'dogecoin', symbol: 'doge', name: 'Dogecoin' }, amount: 100 }],
  }).expect(200);
  assert.equal(sync.body.added, 3);
  const holdings = (await agent.get('/api/portfolio')).body.holdings;
  assert.equal(holdings.find((h) => h.coinId === 'bitcoin').amount, 2);
  assert.equal(holdings.find((h) => h.coinId === 'dogecoin').amount, 100);
  // Amount 0 removes a holding.
  await agent.post('/api/portfolio').send({ coin: { id: 'dogecoin' }, amount: 0 }).expect(200);
  assert.equal((await agent.get('/api/portfolio')).body.holdings.length, 1);
});

test('alerts: create, validate, re-arm, delete; others cannot touch them', async () => {
  const a = request.agent(app);
  await a.post('/api/auth/demo').send({}).expect(201);
  const created = await a.post('/api/alerts').send({ coin: { id: 'bitcoin', name: 'Bitcoin' }, direction: 'above', target: 120000, currency: 'usd' }).expect(201);
  await a.post('/api/alerts').send({ coin: { id: 'bitcoin' }, direction: 'sideways', target: 1 }).expect(400);
  await a.post('/api/alerts').send({ coin: { id: 'bitcoin' }, direction: 'above', target: -5 }).expect(400);
  const id = created.body.alert.id;
  const b = request.agent(app);
  await b.post('/api/auth/demo').send({}).expect(201);
  await b.delete(`/api/alerts/${id}`).expect(404);
  await a.post(`/api/alerts/${id}/rearm`).send({}).expect(200);
  await a.delete(`/api/alerts/${id}`).expect(200);
});

test('push subscribe answers a clear 503 when VAPID keys are missing', async () => {
  const a = request.agent(app);
  await a.post('/api/auth/demo').send({}).expect(201);
  const res = await a.post('/api/push/subscribe').send({ endpoint: 'https://push.example/x', keys: { p256dh: 'p'.repeat(20), auth: 'a'.repeat(10) } }).expect(503);
  assert.equal(res.body.code, 'push_off');
  await request(app).get('/api/push/key').expect(404);
});

test('register, login, delete account removes the data too', async () => {
  const agent = request.agent(app);
  const reg = await agent.post('/api/auth/register').send({ name: 'Meera', email: 'meera@example.com', password: 'longpassword' }).expect(201);
  await agent.post('/api/watchlist').send({ id: 'ethereum' }).expect(201);
  await request(app).post('/api/auth/login').send({ email: 'meera@example.com', password: 'wrongpassword' }).expect(401);
  await agent.delete('/api/auth/account').send({ password: 'longpassword' }).expect(200);
  await request(app).post('/api/auth/login').send({ email: 'meera@example.com', password: 'longpassword' }).expect(401);
  assert.equal(await mongoose.connection.db.collection('watches').countDocuments({ userId: reg.body.user.id }), 0);
});

test('cross-site writes are blocked', async () => {
  await request(app).post('/api/auth/demo').set('Origin', 'https://evil.example').send({}).expect(403);
});

test('bad input gets a readable 400', async () => {
  const res = await request(app).post('/api/auth/register').send({ name: 'A', email: 'nope', password: 'x' }).expect(400);
  assert.ok(res.body.error);
});

test('with a database, market answers are also cached in Mongo (TTL collection)', async () => {
  await request(app).get('/api/global').expect(200);
  const entry = await mongoose.connection.db.collection('cacheentries').findOne({ _id: { $regex: '^cg:/global' } });
  assert.ok(entry?.value?.data?.active_cryptocurrencies);
  assert.ok(entry.expiresAt > new Date());
});
