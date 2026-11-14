// "Ask CryptoChecker": an AI agent with three tools (screen the market, look up one coin, read my portfolio),
// and the AI portfolio check-up. Every number the user sees comes from CoinGecko through a tool, never from
// the model: the table under an answer is built here from the tool result, and the model only writes the
// short sentence above it.

import { z } from 'zod';
import { ApiError } from './lib/http.js';

export const DISCLAIMER = 'This is general information, not financial advice.';
const STABLES = new Set(['tether', 'usd-coin', 'dai', 'first-digital-usd', 'ethena-usde', 'true-usd', 'paypal-usd', 'usds']);
const r2 = (n) => (n === null || n === undefined || Number.isNaN(Number(n)) ? null : Math.round(Number(n) * 100) / 100);
const price = (n) => (n === null || n === undefined ? null : Number(n) >= 1 ? r2(n) : Number(Number(n).toPrecision(4)));

export const AGENT_SYSTEM = [
  'You are CryptoChecker, a careful market assistant inside a crypto price app.',
  'Use the tools for every price, percentage or holding. Never guess or remember numbers.',
  'For questions about a group of coins ("top 50", "fell over 5%", "biggest gainers"), call screen_markets with the right filters.',
  'For one coin, call get_coin. For the user\'s own holdings, call get_my_portfolio.',
  'After the tool answers, reply in one to three short, plain sentences. The app shows the rows from the tool as a table under your reply, so do not draw a table.',
  'Never tell the user to buy, sell or hold anything. If asked, explain that you can only describe the data.',
].join('\n');

/** Tools for kit `ai.agent`. ctx = { market, currency, holdings: () => Promise<[{coinId, amount, name, symbol}]> } */
export const agentTools = {
  screen_markets: {
    description: 'List coins from the top N by market cap, optionally filtered by 24h change, sorted, with live prices.',
    parameters: {
      type: 'object',
      properties: {
        top: { type: 'integer', minimum: 1, maximum: 250, description: 'Look only at the top N coins by market cap (default 100).' },
        min_change_24h: { type: 'number', description: 'Keep coins whose 24h % change is at least this (e.g. 5 for "rose over 5%").' },
        max_change_24h: { type: 'number', description: 'Keep coins whose 24h % change is at most this (e.g. -5 for "fell over 5%").' },
        sort: { type: 'string', enum: ['market_cap', 'change_24h_asc', 'change_24h_desc', 'change_7d_asc', 'change_7d_desc'] },
        limit: { type: 'integer', minimum: 1, maximum: 25, description: 'How many rows to return (default 10).' },
      },
    },
    async run(args, ctx) {
      const top = clampInt(args.top, 1, 250, 100);
      const limit = clampInt(args.limit, 1, 25, 10);
      const list = await ctx.market.markets({ currency: ctx.currency, perPage: top, page: 1 });
      let rows = list.map((c) => ({
        rank: c.market_cap_rank, name: c.name, symbol: String(c.symbol).toUpperCase(), id: c.id,
        price: price(c.current_price), change_24h: r2(c.price_change_percentage_24h_in_currency ?? c.price_change_percentage_24h),
        change_7d: r2(c.price_change_percentage_7d_in_currency), market_cap: Math.round(c.market_cap || 0),
      }));
      if (Number.isFinite(args.min_change_24h)) rows = rows.filter((c) => c.change_24h !== null && c.change_24h >= args.min_change_24h);
      if (Number.isFinite(args.max_change_24h)) rows = rows.filter((c) => c.change_24h !== null && c.change_24h <= args.max_change_24h);
      const by = { change_24h_asc: ['change_24h', 1], change_24h_desc: ['change_24h', -1], change_7d_asc: ['change_7d', 1], change_7d_desc: ['change_7d', -1] }[args.sort];
      if (by) rows.sort((a, b) => by[1] * ((a[by[0]] ?? 0) - (b[by[0]] ?? 0)));
      return { source: 'cryptochecker-tool', kind: 'coins', currency: ctx.currency, looked_at: list.length, matched: rows.length, rows: rows.slice(0, limit) };
    },
  },
  get_coin: {
    description: 'Live price, % changes, rank and all-time high for one coin, by CoinGecko id or by name.',
    parameters: { type: 'object', properties: { query: { type: 'string', description: 'Coin id, name or symbol, e.g. "bitcoin", "Solana", "eth".' } }, required: ['query'] },
    async run(args, ctx) {
      const q = String(args.query || '').trim().toLowerCase().slice(0, 60);
      if (!q) return { error: 'Say which coin.' };
      const found = await ctx.market.search(q);
      const hit = (found.coins || []).find((c) => c.id === q || String(c.symbol).toLowerCase() === q) || (found.coins || [])[0];
      if (!hit) return { error: `No coin called "${q}".` };
      const [row] = await ctx.market.markets({ currency: ctx.currency, ids: [hit.id], perPage: 1 });
      if (!row) return { error: `No market data for ${hit.name}.` };
      return {
        source: 'cryptochecker-tool', kind: 'coins', currency: ctx.currency,
        rows: [{ rank: row.market_cap_rank, name: row.name, symbol: String(row.symbol).toUpperCase(), id: row.id, price: price(row.current_price), change_24h: r2(row.price_change_percentage_24h_in_currency), change_7d: r2(row.price_change_percentage_7d_in_currency), market_cap: Math.round(row.market_cap || 0) }],
        all_time_high: price(row.ath), from_ath_percent: r2(row.ath ? ((row.current_price - row.ath) / row.ath) * 100 : null),
      };
    },
  },
  get_my_portfolio: {
    description: "The signed-in user's holdings with live value and weight.",
    parameters: { type: 'object', properties: {} },
    async run(_args, ctx) {
      const holdings = await ctx.holdings();
      if (!holdings.length) return { source: 'cryptochecker-tool', kind: 'holdings', rows: [], note: 'The portfolio is empty.' };
      const valued = await valueHoldings(ctx.market, holdings, ctx.currency);
      return { source: 'cryptochecker-tool', kind: 'holdings', currency: ctx.currency, total_value: r2(valued.total), rows: valued.rows };
    },
  },
};

const clampInt = (v, min, max, dflt) => (Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Math.round(Number(v)))) : dflt);

/** Last tool result with rows → a table for the UI. */
export function tableFrom(steps) {
  const step = [...steps].reverse().find((s) => Array.isArray(s.result?.rows) && s.result.rows.length);
  if (!step) return null;
  const { kind, rows, currency } = step.result;
  if (kind === 'holdings') {
    return { kind, currency, columns: ['Coin', 'Amount', 'Price', '24h %', 'Value', 'Weight %'], rows: rows.map((r) => [r.name, r.amount, r.price, r.change_24h, r.value, r.weight]), ids: rows.map((r) => r.id) };
  }
  return { kind, currency, columns: ['#', 'Coin', 'Price', '24h %', '7d %'], rows: rows.map((r) => [r.rank, `${r.name} (${r.symbol})`, r.price, r.change_24h, r.change_7d]), ids: rows.map((r) => r.id) };
}

/** Live value of holdings. rows sorted by value, weight in % of total. */
export async function valueHoldings(market, holdings, currency) {
  const prices = await market.price(holdings.map((h) => h.coinId), currency);
  let total = 0;
  const rows = holdings.map((h) => {
    const p = prices[h.coinId]?.[currency] ?? null;
    const value = p === null ? null : p * h.amount;
    if (value) total += value;
    return { id: h.coinId, name: h.name || h.coinId, symbol: String(h.symbol || '').toUpperCase(), amount: h.amount, price: price(p), change_24h: r2(prices[h.coinId]?.[`${currency}_24h_change`]), value: r2(value) };
  });
  for (const r of rows) r.weight = total > 0 && r.value ? r2((r.value / total) * 100) : 0;
  rows.sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  return { total, rows };
}

/**
 * Plain numbers for the check-up, worked out here (not by the model):
 * concentration (Herfindahl index → "effective number of coins"), biggest position, stablecoin share,
 * BTC+ETH share and a weighted 24h move as a rough volatility signal.
 */
export function portfolioMetrics(rows) {
  const valued = rows.filter((r) => r.value > 0);
  const total = valued.reduce((s, r) => s + r.value, 0);
  if (!total) return null;
  const w = valued.map((r) => r.value / total);
  const hhi = w.reduce((s, x) => s + x * x, 0);
  const share = (pred) => r2((valued.filter(pred).reduce((s, r) => s + r.value, 0) / total) * 100);
  const biggest = valued.reduce((a, b) => (b.value > a.value ? b : a));
  const move = valued.reduce((s, r, i) => s + w[i] * Math.abs(r.change_24h ?? 0), 0);
  const stable = share((r) => STABLES.has(r.id));
  const top = r2((biggest.value / total) * 100);
  const riskBand = top >= 60 || (stable < 10 && move > 6) ? 'high' : top >= 35 || move > 3 ? 'medium' : 'low';
  return {
    coins: valued.length,
    effective_coins: r2(1 / hhi),
    biggest: { name: biggest.name, weight: top },
    stablecoin_share: stable,
    btc_eth_share: share((r) => r.id === 'bitcoin' || r.id === 'ethereum'),
    weighted_24h_move: r2(move),
    risk_band: riskBand,
  };
}

export const checkupSchema = z.object({
  summary: z.string().min(10).max(400),
  diversification: z.object({ score: z.number().int().min(1).max(10), comment: z.string().min(3).max(300) }),
  risk: z.object({ level: z.enum(['low', 'medium', 'high']), comment: z.string().min(3).max(300) }),
  points: z.array(z.string().min(3).max(220)).min(1).max(4),
});

export const CHECKUP_SYSTEM = [
  'You review a crypto portfolio for diversification and risk, for a beginner.',
  'Use only the numbers given. Be plain and specific (name coins and percentages).',
  'Do not tell the user to buy, sell or hold any coin; describe the risks instead.',
  'JSON shape: {"summary": string, "diversification": {"score": 1-10 integer, "comment": string}, "risk": {"level": "low"|"medium"|"high", "comment": string}, "points": [1-4 short strings]}.',
].join('\n');

export function checkupPrompt(rows, metrics, currency) {
  const lines = rows.filter((r) => r.value > 0).map((r) => `- ${r.name} (${r.symbol}): ${r.weight}% of the portfolio, 24h ${r.change_24h ?? 'n/a'}%`);
  return [
    'PORTFOLIO CHECK-UP',
    `Currency: ${currency.toUpperCase()}. Holdings:`,
    ...lines,
    `Measured: ${metrics.coins} coins, effective number of coins ${metrics.effective_coins}, biggest position ${metrics.biggest.name} at ${metrics.biggest.weight}%, stablecoins ${metrics.stablecoin_share}%, BTC+ETH ${metrics.btc_eth_share}%, weighted 24h move ${metrics.weighted_24h_move}%. Rule-based risk band: ${metrics.risk_band}.`,
  ].join('\n');
}

/** zod for the agent request. */
export const askInput = z.object({
  question: z.string().trim().min(3).max(300),
  currency: z.enum(['usd', 'eur', 'gbp', 'inr', 'jpy', 'aud', 'cad']).default('usd'),
  history: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(600) })).max(6).default([]),
});

export function requireAi(ai) {
  if (!ai.configured()) throw new ApiError(503, 'AI switches on soon. Market data, charts and your lists work already.', { code: 'ai_off' });
}
