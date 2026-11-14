import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDb } from '../lib/db.js';
import { fixtureFetch } from '../dev/market-fixture.mjs';
import { createMarket } from '../market.js';
import { models } from '../models.js';
import { checkAlerts, pushConfig, webPushSender } from '../alerts.js';

let mem;
before(async () => { mem = await MongoMemoryServer.create(); await connectDb(mem.getUri(), 'cryptochecker-alerts-test'); });
after(async () => { await mongoose.disconnect(); await mem.stop(); });

test('push is off without VAPID keys (no crash, no sender)', () => {
  assert.equal(pushConfig({}), null);
  assert.equal(webPushSender(null), null);
  assert.deepEqual(pushConfig({ VAPID_PUBLIC_KEY: 'pub', VAPID_PRIVATE_KEY: 'priv' }).subject, 'mailto:alerts@cryptochecker.example');
});

test('crossed alerts trigger once, push goes to every device, dead subscriptions are removed', async () => {
  const { Alert, PushSub } = models();
  // Fixture: bitcoin 97,000 USD, ethereum 3,400 USD.
  await Alert.create([
    { userId: 'u1', coinId: 'bitcoin', name: 'Bitcoin', direction: 'above', target: 90000, currency: 'usd' },  // fires
    { userId: 'u1', coinId: 'bitcoin', name: 'Bitcoin', direction: 'above', target: 150000, currency: 'usd' }, // waits
    { userId: 'u2', coinId: 'ethereum', name: 'Ethereum', direction: 'below', target: 3500, currency: 'usd' }, // fires
    { userId: 'u2', coinId: 'ethereum', name: 'Ethereum', direction: 'below', target: 1000, currency: 'eur' }, // waits
  ]);
  await PushSub.create([
    { userId: 'u1', endpoint: 'https://push.example/a', keys: { p256dh: 'k'.repeat(20), auth: 'a'.repeat(8) } },
    { userId: 'u1', endpoint: 'https://push.example/gone', keys: { p256dh: 'k'.repeat(20), auth: 'a'.repeat(8) } },
  ]);
  const sent = [];
  const send = async (sub, payload) => {
    if (sub.endpoint.endsWith('/gone')) throw Object.assign(new Error('gone'), { statusCode: 410 });
    sent.push({ endpoint: sub.endpoint, payload });
  };
  const f = fixtureFetch();
  const result = await checkAlerts({ market: createMarket({ fetch: f }), send });
  assert.equal(result.checked, 4);
  assert.equal(result.triggered, 2);
  assert.equal(result.pushed, 1);
  assert.equal(result.removedSubscriptions, 1);
  assert.match(sent[0].payload.title, /Bitcoin is above \$90,000/);
  assert.equal(sent[0].payload.url, '/coin/bitcoin');
  assert.equal(f.calls.filter((p) => p === '/simple/price').length, 2); // one call per currency
  // Second run: nothing fires twice.
  const again = await checkAlerts({ market: createMarket({ fetch: fixtureFetch() }), send });
  assert.equal(again.triggered, 0);
  assert.equal(await Alert.countDocuments({ triggeredAt: { $ne: null } }), 2);
});

test('without a sender alerts still trigger (shown in the app)', async () => {
  const { Alert } = models();
  await Alert.create({ userId: 'u3', coinId: 'solana', name: 'Solana', direction: 'above', target: 1, currency: 'usd' });
  const result = await checkAlerts({ market: createMarket({ fetch: fixtureFetch() }), send: null });
  assert.equal(result.triggered, 1);
  assert.equal(result.pushed, 0);
});
