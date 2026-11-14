import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startFakeCoinGecko } from './helpers.js';

// The real Netlify handler, built the way Netlify builds it: no database, no AI keys, no VAPID keys.
let cg, handler;
before(async () => {
  cg = await startFakeCoinGecko();
  process.env.COINGECKO_BASE_URL = cg.url;
  delete process.env.MONGODB_URI;
  for (const k of ['GROQ_API_KEY', 'GEMINI_API_KEY', 'OPENROUTER_API_KEY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY']) delete process.env[k];
  ({ handler } = await import('../../netlify/functions/api.mjs'));
});
after(async () => { await cg.close(); });

// What Netlify sends after the /api/* → /.netlify/functions/api/:splat rewrite.
const event = (path, extra = {}) => ({ path, rawUrl: `https://x.netlify.app${path}`, httpMethod: 'GET', headers: { host: 'x.netlify.app' }, multiValueHeaders: {}, queryStringParameters: {}, body: null, isBase64Encoded: false, ...extra });

test('Netlify handler serves the API on the original /api path', async () => {
  const res = await handler(event('/api/health'), {});
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.ok, true);
  assert.equal(body.db, false);
  assert.deepEqual(body.ai, []);
  assert.equal(body.push, false);
});

test('Netlify handler serves the API on the function path', async () => {
  const res = await handler(event('/.netlify/functions/api/health'), {});
  assert.equal(res.statusCode, 200);
});

test('market data works through the handler with no database, well under the 6 MB limit', async () => {
  const res = await handler(event('/api/markets', { queryStringParameters: { perPage: '250', currency: 'eur' } }), {});
  assert.equal(res.statusCode, 200);
  const rows = JSON.parse(res.body);
  assert.equal(rows.length, 60); // the fixture has 60 coins
  assert.ok(Buffer.byteLength(res.body) < 6 * 1024 * 1024);
});

test('without a database, account routes answer a clear 503 (not a crash)', async () => {
  const res = await handler(event('/api/auth/me'), {});
  assert.equal(res.statusCode, 503);
  assert.match(JSON.parse(res.body).error, /switch on soon/);
});

test('scheduled alert check exits cleanly with no database', async () => {
  const { default: run, config } = await import('../../netlify/functions/check-alerts.mjs');
  assert.equal(config.schedule, '*/15 * * * *');
  const res = await run();
  assert.equal(res.status, 200);
  assert.match(await res.text(), /no database/);
});
