// Offline stand-in for CoinGecko (tests, Playwright, `MARKET_FIXTURES=1 npm run dev`).
// Made-up but realistic numbers from a seeded random generator: same output every run.
// The shape matches the real API for the fields the app reads.

const NAMES = [
  ['bitcoin', 'btc', 'Bitcoin', 97000], ['ethereum', 'eth', 'Ethereum', 3400], ['tether', 'usdt', 'Tether', 1],
  ['ripple', 'xrp', 'XRP', 2.3], ['binancecoin', 'bnb', 'BNB', 690], ['solana', 'sol', 'Solana', 190],
  ['usd-coin', 'usdc', 'USDC', 1], ['dogecoin', 'doge', 'Dogecoin', 0.32], ['cardano', 'ada', 'Cardano', 0.9],
  ['tron', 'trx', 'TRON', 0.25], ['chainlink', 'link', 'Chainlink', 22], ['avalanche-2', 'avax', 'Avalanche', 36],
  ['stellar', 'xlm', 'Stellar', 0.4], ['sui', 'sui', 'Sui', 4.1], ['hedera-hashgraph', 'hbar', 'Hedera', 0.28],
  ['the-open-network', 'ton', 'Toncoin', 5.2], ['shiba-inu', 'shib', 'Shiba Inu', 0.000021], ['litecoin', 'ltc', 'Litecoin', 105],
  ['polkadot', 'dot', 'Polkadot', 6.8], ['bitcoin-cash', 'bch', 'Bitcoin Cash', 430], ['uniswap', 'uni', 'Uniswap', 13],
  ['pepe', 'pepe', 'Pepe', 0.000017], ['near', 'near', 'NEAR Protocol', 5.1], ['aptos', 'apt', 'Aptos', 8.9],
  ['internet-computer', 'icp', 'Internet Computer', 9.6], ['dai', 'dai', 'Dai', 1], ['ethereum-classic', 'etc', 'Ethereum Classic', 26],
  ['monero', 'xmr', 'Monero', 195], ['aave', 'aave', 'Aave', 310], ['render-token', 'render', 'Render', 7.1],
  ['cosmos', 'atom', 'Cosmos Hub', 6.3], ['arbitrum', 'arb', 'Arbitrum', 0.75], ['filecoin', 'fil', 'Filecoin', 5],
  ['optimism', 'op', 'Optimism', 1.9], ['algorand', 'algo', 'Algorand', 0.38], ['vechain', 'vet', 'VeChain', 0.045],
  ['injective-protocol', 'inj', 'Injective', 22], ['stacks', 'stx', 'Stacks', 1.6], ['immutable-x', 'imx', 'Immutable', 1.3],
  ['the-graph', 'grt', 'The Graph', 0.21], ['fantom', 'ftm', 'Fantom', 0.7], ['bonk', 'bonk', 'Bonk', 0.00003],
  ['theta-token', 'theta', 'Theta Network', 2.1], ['maker', 'mkr', 'Maker', 1600], ['lido-dao', 'ldo', 'Lido DAO', 1.8],
  ['jupiter-exchange-solana', 'jup', 'Jupiter', 0.9], ['the-sandbox', 'sand', 'The Sandbox', 0.55], ['decentraland', 'mana', 'Decentraland', 0.5],
  ['tezos', 'xtz', 'Tezos', 1.2], ['eos', 'eos', 'EOS', 0.8], ['flow', 'flow', 'Flow', 0.75], ['kaspa', 'kas', 'Kaspa', 0.12],
  ['axie-infinity', 'axs', 'Axie Infinity', 6.5], ['curve-dao-token', 'crv', 'Curve DAO', 0.9], ['gala', 'gala', 'GALA', 0.035],
  ['chiliz', 'chz', 'Chiliz', 0.09], ['iota', 'iota', 'IOTA', 0.3], ['neo', 'neo', 'NEO', 14], ['zcash', 'zec', 'Zcash', 55], ['dash', 'dash', 'Dash', 33],
];
const FX = { usd: 1, eur: 0.93, gbp: 0.79, inr: 84.3, jpy: 151, aud: 1.53, cad: 1.39 };
const STABLE = new Set(['tether', 'usd-coin', 'dai']);

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}
const seedOf = (text) => [...text].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);

/** 24h change: a fixed mix so screens and the AI agent always have fallers (< -5 %) and risers. */
function change24(i, id) {
  if (STABLE.has(id)) return (i % 2 ? 0.01 : -0.02);
  const r = rng(seedOf(id))();
  if (i % 7 === 3) return -5.5 - r * 4; // every 7th coin fell more than 5 %
  if (i % 9 === 4) return 6 + r * 5;
  return (r - 0.5) * 8;
}

function coins() {
  return NAMES.map(([id, symbol, name, price], i) => {
    const r = rng(seedOf(id));
    const c24 = change24(i, id);
    const supply = Math.round((4e11 / Math.max(price, 0.00001)) / (i + 1));
    return { id, symbol, name, price, rank: i + 1, c24, c1h: (r() - 0.5) * 2, c7d: c24 * 1.4 + (r() - 0.5) * 6, supply };
  });
}

function sparkline(c) {
  const r = rng(seedOf(c.id + 'spark'));
  const pts = [];
  const start = c.price / (1 + c.c7d / 100);
  for (let i = 0; i < 168; i++) {
    const t = i / 167;
    pts.push(start + (c.price - start) * t + c.price * (STABLE.has(c.id) ? 0.0005 : 0.012) * (r() - 0.5));
  }
  pts[167] = c.price;
  return pts;
}

function marketRow(c, cur) {
  const fx = FX[cur] ?? 1;
  const p = c.price * fx;
  return {
    id: c.id, symbol: c.symbol, name: c.name, image: '/coin.svg',
    current_price: p, market_cap: p * c.supply, market_cap_rank: c.rank, total_volume: p * c.supply * 0.04,
    high_24h: p * 1.02, low_24h: p * 0.97, price_change_24h: p * c.c24 / 100,
    price_change_percentage_24h: c.c24, price_change_percentage_1h_in_currency: c.c1h,
    price_change_percentage_24h_in_currency: c.c24, price_change_percentage_7d_in_currency: c.c7d,
    circulating_supply: c.supply, total_supply: c.supply, max_supply: c.id === 'bitcoin' ? 21000000 : null,
    ath: p * 1.3, ath_date: '2025-10-06T00:00:00.000Z', atl: p * 0.01, atl_date: '2015-01-14T00:00:00.000Z',
    last_updated: '2026-11-14T08:00:00.000Z',
    sparkline_in_7d: { price: sparkline(c).map((x) => x * fx) },
  };
}

function ohlc(c, cur, days) {
  const fx = FX[cur] ?? 1;
  const count = days <= 2 ? 48 : days <= 30 ? Math.round(days * 6) : Math.round(days / 4 * 1);
  const step = (days * 86400000) / count;
  const r = rng(seedOf(c.id + days));
  const end = Date.UTC(2026, 10, 14, 8);
  let open = c.price * fx * (1 - c.c7d / 100 * Math.min(1, days / 7));
  const rows = [];
  for (let i = 0; i < count; i++) {
    const target = c.price * fx;
    const drift = (target - open) / (count - i);
    const close = Math.max(open + drift + open * 0.02 * (r() - 0.5), 1e-9);
    const high = Math.max(open, close) * (1 + r() * 0.01);
    const low = Math.min(open, close) * (1 - r() * 0.01);
    rows.push([end - (count - 1 - i) * step, open, high, low, close]);
    open = close;
  }
  return rows;
}

/** A fetch() that answers CoinGecko URLs from the fixture. `calls` counts upstream hits. */
export function fixtureFetch() {
  const all = coins();
  const byId = new Map(all.map((c) => [c.id, c]));
  const calls = [];
  const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

  async function fetchImpl(input) {
    const url = new URL(String(input));
    const path = url.pathname.replace(/^.*\/api\/v3/, '');
    const q = Object.fromEntries(url.searchParams);
    calls.push(path);
    const cur = q.vs_currency || q.vs_currencies || 'usd';
    if (path === '/coins/markets') {
      let list = all;
      if (q.ids) { const want = new Set(q.ids.split(',')); list = all.filter((c) => want.has(c.id)); }
      const per = Number(q.per_page || 100), page = Number(q.page || 1);
      return json(list.slice((page - 1) * per, page * per).map((c) => marketRow(c, cur)));
    }
    if (path === '/global') {
      return json({ data: {
        active_cryptocurrencies: 17642, markets: 1290,
        total_market_cap: Object.fromEntries(Object.entries(FX).map(([k, v]) => [k, 3.42e12 * v])),
        total_volume: Object.fromEntries(Object.entries(FX).map(([k, v]) => [k, 1.18e11 * v])),
        market_cap_percentage: { btc: 56.4, eth: 12.1 }, market_cap_change_percentage_24h_usd: -1.8,
      } });
    }
    if (path === '/search/trending') {
      return json({ coins: all.slice(5, 12).map((c, i) => ({ item: { id: c.id, coin_id: i, name: c.name, symbol: c.symbol, market_cap_rank: c.rank, small: '/coin.svg', thumb: '/coin.svg', data: { price_change_percentage_24h: { usd: c.c24 } } } })) });
    }
    if (path === '/search') {
      const term = String(q.query || '').toLowerCase();
      return json({ coins: all.filter((c) => c.name.toLowerCase().includes(term) || c.symbol.includes(term)).slice(0, 25).map((c) => ({ id: c.id, name: c.name, symbol: c.symbol.toUpperCase(), market_cap_rank: c.rank, thumb: '/coin.svg', large: '/coin.svg' })) });
    }
    if (path === '/simple/price') {
      const out = {};
      for (const id of String(q.ids || '').split(',')) {
        const c = byId.get(id);
        if (c) out[id] = { [cur]: c.price * (FX[cur] ?? 1), [`${cur}_24h_change`]: c.c24 };
      }
      return json(out);
    }
    const m = path.match(/^\/coins\/([^/]+)(\/market_chart|\/ohlc)?$/);
    if (m) {
      const c = byId.get(decodeURIComponent(m[1]));
      if (!c) return json({ error: 'coin not found' }, 404);
      const days = Number(q.days || 7);
      if (m[2] === '/ohlc') return json(ohlc(c, cur, days));
      if (m[2] === '/market_chart') return json({ prices: ohlc(c, cur, days).map(([t, , , , close]) => [t, close]) });
      const row = Object.fromEntries(Object.keys(FX).map((k) => [k, marketRow(c, k)]));
      const per = (field) => Object.fromEntries(Object.keys(FX).map((k) => [k, row[k][field]]));
      return json({
        id: c.id, symbol: c.symbol, name: c.name, market_cap_rank: c.rank,
        image: { thumb: '/coin.svg', small: '/coin.svg', large: '/coin.svg' },
        categories: STABLE.has(c.id) ? ['Stablecoins'] : ['Layer 1 (L1)'],
        description: { en: `${c.name} is sample data used when CryptoChecker runs offline. These numbers are not real.` },
        links: { homepage: [], blockchain_site: [], subreddit_url: null },
        market_data: {
          current_price: per('current_price'), market_cap: per('market_cap'), total_volume: per('total_volume'),
          high_24h: per('high_24h'), low_24h: per('low_24h'), ath: per('ath'), ath_date: per('ath_date'), atl: per('atl'), atl_date: per('atl_date'),
          price_change_percentage_24h_in_currency: per('price_change_percentage_24h_in_currency'),
          price_change_percentage_7d_in_currency: per('price_change_percentage_7d_in_currency'),
          price_change_percentage_30d_in_currency: per('price_change_percentage_7d_in_currency'),
          circulating_supply: c.supply, max_supply: c.id === 'bitcoin' ? 21000000 : null,
        },
      });
    }
    return json({ error: 'not found' }, 404);
  }
  fetchImpl.calls = calls;
  return fetchImpl;
}
