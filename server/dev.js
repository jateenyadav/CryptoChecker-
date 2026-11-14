// Local API server. Uses MONGODB_URI if set, otherwise an in-memory Mongo.
// With no AI keys it starts the fake AI (server/dev/fake-ai.mjs) plus a fake tool planner, so every
// screen works offline. MARKET_FIXTURES=1 swaps CoinGecko for made-up sample prices (used by Playwright).
// NO_DB=1 starts with no database at all, to see the site the way it runs before MONGODB_URI is set.

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Load .env (and the shared secrets file outside the repo) without a dependency.
for (const file of [resolve('.env'), resolve(process.env.HOME || '', 'Desktop/RND/.secrets/shared.env')]) {
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]] && m[2]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const { APP } = await import('./app.js');
process.env.MONGODB_DB ||= APP.slug;
// The Vite dev proxy rewrites Host, so allow the local web origins explicitly.
process.env.WEB_ORIGINS ||= 'http://localhost:5173,http://localhost:4173';

if (process.env.NO_DB) delete process.env.MONGODB_URI;
else if (!process.env.MONGODB_URI) {
  const { MongoMemoryServer } = await import('mongodb-memory-server');
  const mem = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mem.getUri();
  console.log('Using an in-memory database (set MONGODB_URI to use Atlas).');
}

const { createAi, providersFromEnv } = await import('./lib/ai.js');
const { log } = await import('./lib/http.js');
let ai;
if (process.env.NO_AI) {
  ai = createAi({ providers: [] });
} else if (!process.env.GROQ_API_KEY && !process.env.GEMINI_API_KEY && !process.env.OPENROUTER_API_KEY) {
  const { startFakeAi } = await import('./dev/fake-ai.mjs');
  const { fakeToolFetch } = await import('./dev/fake-tools.mjs');
  const fixtures = (await import('./dev/fixtures.mjs')).default;
  const fake = await startFakeAi({ fixtures });
  ai = createAi({ providers: providersFromEnv({ GROQ_API_KEY: 'fake', GROQ_BASE_URL: fake.url }), fetch: fakeToolFetch(), budgetMs: 8000, log });
  console.log(`No AI keys found: using the fake AI at ${fake.url}`);
}

let market;
if (process.env.MARKET_FIXTURES) {
  const { createMarket } = await import('./market.js');
  const { fixtureFetch } = await import('./dev/market-fixture.mjs');
  market = createMarket({ fetch: fixtureFetch() });
  console.log('MARKET_FIXTURES=1: sample prices, not real data.');
}

const { createApp } = await import('./app.js');
const port = Number(process.env.PORT || 8888);
createApp({ ai, market }).listen(port, () => console.log(`${APP.name} API on http://localhost:${port}/api/health`));
