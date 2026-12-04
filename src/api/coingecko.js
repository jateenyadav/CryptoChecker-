/**
 * Market data. The browser only talks to our own API (a Netlify Function), which calls CoinGecko's
 * free API and caches the answers, so visitors never hit CoinGecko's rate limit directly.
 */
import { api } from "./client.js";

export const SUPPORTED_CURRENCIES = ["usd", "eur", "gbp", "inr", "jpy", "aud", "cad"];

/** Paginated market list with 7d sparkline data and % changes. */
export function getMarkets({ currency = "usd", page = 1, perPage = 50, ids, order = "market_cap_desc" } = {}) {
  return api("/markets", { params: { currency, page, perPage, order, ids: ids?.length ? ids.join(",") : undefined } });
}
export const getCoin = (id) => api(`/coins/${encodeURIComponent(id)}`);
export const getCoinChart = (id, { currency = "usd", days = 7 } = {}) => api(`/coins/${encodeURIComponent(id)}/chart`, { params: { currency, days } });
/** Candles: [[time, open, high, low, close], ...] */
export const getOhlc = (id, { currency = "usd", days = 7 } = {}) => api(`/coins/${encodeURIComponent(id)}/ohlc`, { params: { currency, days } });
export const getGlobal = () => api("/global");
export const getTrending = () => api("/trending");
export function search(query) {
  const q = query?.trim();
  if (!q) return Promise.resolve({ coins: [] });
  return api("/search", { params: { q } });
}
export function getSimplePrice(ids, currency = "usd") {
  if (!ids?.length) return Promise.resolve({});
  return api("/simple-price", { params: { ids: ids.join(","), currency } });
}
export const getTopCoins = (currency = "usd", perPage = 100) => getMarkets({ currency, perPage, page: 1 });
