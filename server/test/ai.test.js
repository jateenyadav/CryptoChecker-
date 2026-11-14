import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { startFakeAi } from '../dev/fake-ai.mjs';
import { fakeToolFetch, planTool } from '../dev/fake-tools.mjs';
import fixtures from '../dev/fixtures.mjs';
import { fixtureFetch } from '../dev/market-fixture.mjs';
import { createAi, providersFromEnv } from '../lib/ai.js';
import { memoryCounterStore } from '../lib/limits.js';
import { connectDb } from '../lib/db.js';
import { createMarket } from '../market.js';
import { portfolioMetrics, tableFrom } from '../agent.js';
import { createApp } from '../app.js';

let mem, fake, app, noAiApp;

before(async () => {
  mem = await MongoMemoryServer.create();
  fake = await startFakeAi({ fixtures });
  const ai = createAi({ providers: providersFromEnv({ GROQ_API_KEY: 'x', GROQ_BASE_URL: fake.url }), fetch: fakeToolFetch() });
  const market = createMarket({ fetch: fixtureFetch() });
  const db = () => connectDb(mem.getUri(), 'cryptochecker-ai-test');
  app = createApp({ ai, market, counters: memoryCounterStore(), db, dbConfigured: true, push: null, limits: { aiPerDay: 3 } });
  noAiApp = createApp({ ai: createAi({ providers: [] }), market, counters: memoryCounterStore(), db, dbConfigured: true, push: null });
});
after(async () => { await mongoose.disconnect(); await mem.stop(); await fake.close(); });

test('"Which top-50 coins fell over 5% today?" → screen_markets tool → table + disclaimer', async () => {
  const agent = request.agent(app);
  await agent.post('/api/auth/demo').send({}).expect(201);
  const res = await agent.post('/api/ai/ask').send({ question: 'Which top-50 coins fell over 5% today?', currency: 'usd' }).expect(200);
  assert.equal(res.body.tools[0].tool, 'screen_markets');
  assert.deepEqual(res.body.tools[0].args, { top: 50, max_change_24h: -5, sort: 'change_24h_asc', limit: 10 });
  const { table } = res.body;
  assert.deepEqual(table.columns, ['#', 'Coin', 'Price', '24h %', '7d %']);
  assert.ok(table.rows.length >= 3);
  for (const row of table.rows) { assert.ok(row[0] <= 50); assert.ok(row[3] <= -5); }
  // sorted worst first
  assert.ok(table.rows[0][3] <= table.rows[table.rows.length - 1][3]);
  assert.match(res.body.disclaimer, /not financial advice/);
  assert.match(res.body.text, /match/);
});

test('the agent can read my portfolio (and only mine)', async () => {
  const agent = request.agent(app);
  await agent.post('/api/auth/demo').send({}).expect(201);
  const res = await agent.post('/api/ai/ask').send({ question: 'How is my portfolio doing?' }).expect(200);
  assert.equal(res.body.tools[0].tool, 'get_my_portfolio');
  assert.equal(res.body.table.kind, 'holdings');
  assert.equal(res.body.table.rows.length, 4);
  assert.equal(res.body.table.rows[0][0], 'Bitcoin'); // biggest value first
});

test('one coin lookup by name', async () => {
  const agent = request.agent(app);
  await agent.post('/api/auth/demo').send({}).expect(201);
  const res = await agent.post('/api/ai/ask').send({ question: 'How is solana' }).expect(200);
  assert.equal(res.body.tools[0].tool, 'get_coin');
  assert.equal(res.body.table.rows.length, 1);
  assert.match(res.body.table.rows[0][1], /Solana/);
});

test('portfolio check-up: measured metrics + zod-checked AI review', async () => {
  const agent = request.agent(app);
  await agent.post('/api/auth/demo').send({}).expect(201);
  const res = await agent.post('/api/ai/portfolio-checkup').send({ currency: 'usd' }).expect(200);
  assert.equal(res.body.metrics.coins, 4);
  assert.ok(res.body.metrics.effective_coins > 1 && res.body.metrics.effective_coins < 4);
  assert.equal(res.body.metrics.stablecoin_share, 0);
  assert.ok(['low', 'medium', 'high'].includes(res.body.review.risk.level));
  assert.ok(res.body.review.diversification.score >= 1);
  assert.match(res.body.disclaimer, /not financial advice/);
});

test('empty portfolio check-up is a clear 400', async () => {
  const agent = request.agent(app);
  await agent.post('/api/auth/register').send({ name: 'Zed', email: 'zed@example.com', password: 'longpassword' }).expect(201);
  const res = await agent.post('/api/ai/portfolio-checkup').send({}).expect(400);
  assert.match(res.body.error, /portfolio first/);
});

test('daily AI cap', async () => {
  const agent = request.agent(app);
  await agent.post('/api/auth/demo').send({}).expect(201);
  for (let i = 0; i < 3; i++) await agent.post('/api/ai/ask').send({ question: 'How is bitcoin' }).expect(200);
  const capped = await agent.post('/api/ai/ask').send({ question: 'How is bitcoin' }).expect(429);
  assert.match(capped.body.error, /today/);
});

test('no AI keys → friendly 503 "AI switches on soon"', async () => {
  const agent = request.agent(noAiApp);
  await agent.post('/api/auth/demo').send({}).expect(201);
  const res = await agent.post('/api/ai/ask').send({ question: 'Which coins fell today?' }).expect(503);
  assert.equal(res.body.code, 'ai_off');
  assert.match(res.body.error, /switches on soon/);
});

test('planner rules and metrics maths', () => {
  assert.deepEqual(planTool('top 20 gainers over 3%'), ['screen_markets', { top: 20, min_change_24h: 3, sort: 'change_24h_desc', limit: 10 }]);
  const m = portfolioMetrics([
    { id: 'bitcoin', name: 'Bitcoin', value: 50, change_24h: 2 },
    { id: 'tether', name: 'Tether', value: 50, change_24h: 0 },
  ]);
  assert.equal(m.effective_coins, 2);
  assert.equal(m.stablecoin_share, 50);
  assert.equal(m.biggest.weight, 50);
  assert.equal(m.risk_band, 'medium');
  assert.equal(tableFrom([{ tool: 'get_coin', result: { error: 'x' } }]), null);
});
