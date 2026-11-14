// CoinGecko client for the Netlify Function. Free public API, no key needed (COINGECKO_API_KEY = optional demo key).
//
// Free plan allows roughly 5-30 calls a minute, so every answer is cached:
//   1. in memory, per warm function instance (fast, free, lost on cold start)
//   2. in Mongo (TTL collection) when MONGODB_URI is set, shared by all instances
// A stale copy is kept for an hour and served when CoinGecko is slow or says 429, so the page keeps working.
// Identical requests that arrive together share one upstream call.

import { memoryCache } from './lib/db.js';
import { ApiError, log } from './lib/http.js';

export const CURRENCIES = ['usd', 'eur', 'gbp', 'inr', 'jpy', 'aud', 'cad'];
export const OHLC_DAYS = [1, 7, 14, 30, 90, 180, 365];
const STALE_MS = 60 * 60000;
const UPSTREAM_TIMEOUT_MS = 6000; // Netlify cuts a function off at ~10 s

/** How long each kind of answer stays fresh. */
export const TTL = { markets: 60000, coin: 120000, chart: 300000, ohlc: 300000, global: 180000, trending: 300000, search: 600000, price: 60000 };

/**
 * @param {object} [opts]
 * @param {typeof fetch} [opts.fetch]
 * @param {string} [opts.baseUrl]
 * @param {{get:Function,set:Function}|null} [opts.shared]  second-level cache (Mongo); null = memory only
 * @param {Record<string, number>} [opts.ttl]  fresh time per kind (tests shorten it)
 */
export function createMarket({ fetch: fetchImpl = globalThis.fetch, baseUrl = process.env.COINGECKO_BASE_URL || 'https://api.coingecko.com/api/v3', shared = null, ttl = TTL } = {}) {
  const fresh = memoryCache(400);
  const stale = memoryCache(400);
  const inflight = new Map();
  const stats = { upstream: 0, memoryHits: 0, sharedHits: 0, staleServed: 0 };

  async function upstream(path, params) {
    const url = new URL(baseUrl.replace(/\/$/, '') + path);
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
    const headers = { accept: 'application/json' };
    if (process.env.COINGECKO_API_KEY) headers['x-cg-demo-api-key'] = process.env.COINGECKO_API_KEY;
    stats.upstream++;
    const started = Date.now();
    const res = await fetchImpl(url, { headers, signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) });
    log(res.ok ? 'info' : 'warn', { market: path, status: res.status, ms: Date.now() - started });
    if (res.status === 404) throw new ApiError(404, 'That coin was not found.');
    if (res.status === 429) throw Object.assign(new Error('rate limited'), { status: 429 });
    if (!res.ok) throw Object.assign(new Error(`coingecko ${res.status}`), { status: res.status });
    return res.json();
  }

  /** Cached GET. Fresh memory → fresh shared → upstream → stale copy → friendly error. */
  async function get(kind, path, params = {}) {
    const key = `cg:${path}?${new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined)).toString()}`;
    const mem = await fresh.get(key);
    if (mem !== null) { stats.memoryHits++; return mem; }
    if (shared) {
      const hit = await shared.get(key).catch(() => null);
      if (hit !== null && hit !== undefined) {
        stats.sharedHits++;
        await fresh.set(key, hit, Math.min(ttl[kind], 30000));
        return hit;
      }
    }
    if (inflight.has(key)) return inflight.get(key);
    const job = (async () => {
      try {
        const data = await upstream(path, params);
        await fresh.set(key, data, ttl[kind]);
        await stale.set(key, data, STALE_MS);
        if (shared) await shared.set(key, data, ttl[kind]).catch(() => {});
        return data;
      } catch (err) {
        if (err instanceof ApiError) throw err;
        const old = await stale.get(key);
        if (old !== null) { stats.staleServed++; return old; }
        if (err?.status === 429) throw new ApiError(503, 'Market data is busy right now (free API limit). Please try again in a minute.');
        throw new ApiError(502, 'Market data is not reachable right now. Please try again soon.');
      } finally {
        inflight.delete(key);
      }
    })();
    inflight.set(key, job);
    return job;
  }

  return {
    stats: () => ({ ...stats }),
    markets: ({ currency = 'usd', page = 1, perPage = 50, ids, order = 'market_cap_desc' } = {}) =>
      get('markets', '/coins/markets', { vs_currency: currency, order, per_page: perPage, page, ids: ids?.length ? ids.join(',') : undefined, sparkline: 'true', price_change_percentage: '1h,24h,7d' }),
    coin: (id) => get('coin', `/coins/${encodeURIComponent(id)}`, { localization: 'false', tickers: 'false', market_data: 'true', community_data: 'false', developer_data: 'false', sparkline: 'false' }),
    chart: (id, { currency = 'usd', days = 7 } = {}) => get('chart', `/coins/${encodeURIComponent(id)}/market_chart`, { vs_currency: currency, days }),
    ohlc: (id, { currency = 'usd', days = 7 } = {}) => get('ohlc', `/coins/${encodeURIComponent(id)}/ohlc`, { vs_currency: currency, days }),
    global: () => get('global', '/global'),
    trending: () => get('trending', '/search/trending'),
    search: (q) => get('search', '/search', { query: q }),
    price: (ids, currency = 'usd') => get('price', '/simple/price', { ids: [...ids].sort().join(','), vs_currencies: currency, include_24hr_change: 'true' }),
  };
}

/** Trim a coin-detail answer to what the app shows (CoinGecko sends ~100 KB of extra fields). */
export function slimCoin(c) {
  const md = c.market_data || {};
  const pick = (o) => (o && typeof o === 'object' ? Object.fromEntries(CURRENCIES.map((k) => [k, o[k] ?? null])) : {});
  return {
    id: c.id,
    symbol: c.symbol,
    name: c.name,
    image: c.image,
    market_cap_rank: c.market_cap_rank ?? null,
    categories: (c.categories || []).slice(0, 6),
    description: { en: String(c.description?.en || '').slice(0, 4000) },
    links: {
      homepage: (c.links?.homepage || []).filter(Boolean).slice(0, 1),
      blockchain_site: (c.links?.blockchain_site || []).filter(Boolean).slice(0, 1),
      subreddit_url: c.links?.subreddit_url || null,
    },
    market_data: {
      current_price: pick(md.current_price),
      market_cap: pick(md.market_cap),
      total_volume: pick(md.total_volume),
      high_24h: pick(md.high_24h),
      low_24h: pick(md.low_24h),
      ath: pick(md.ath),
      ath_date: pick(md.ath_date),
      atl: pick(md.atl),
      atl_date: pick(md.atl_date),
      price_change_percentage_24h_in_currency: pick(md.price_change_percentage_24h_in_currency),
      price_change_percentage_7d_in_currency: pick(md.price_change_percentage_7d_in_currency),
      price_change_percentage_30d_in_currency: pick(md.price_change_percentage_30d_in_currency),
      circulating_supply: md.circulating_supply ?? null,
      max_supply: md.max_supply ?? null,
    },
  };
}
