// Canned answers for the fake AI (local dev + tests). The first key found in the prompt wins.
// Keys are matched against JSON-escaped text, so they must not contain double quotes.
export default {
  'PORTFOLIO CHECK-UP': {
    summary: 'Most of the value sits in Bitcoin and Ethereum, with a smaller slice in Solana and Dogecoin.',
    diversification: { score: 5, comment: 'Four coins, but two of them carry most of the weight.' },
    risk: { level: 'medium', comment: 'No stablecoins, so the whole portfolio moves with the market.' },
    points: ['Bitcoin is the biggest position.', 'Dogecoin is small but swings the most day to day.', 'There is no cash-like buffer (stablecoins).'],
  },
};
