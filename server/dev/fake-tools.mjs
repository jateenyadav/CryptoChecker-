// Dev/test only: makes the fake AI behave like a tool-calling model, so the agent loop runs offline.
// Wraps fetch: the first agent turn gets a tool call picked from the question with simple rules;
// the turn after a tool result gets a short summary. Every other AI call passes through to dev/fake-ai.mjs.

const reply = (message) => new Response(JSON.stringify({ id: 'fake-tools', choices: [{ index: 0, message, finish_reason: message.tool_calls ? 'tool_calls' : 'stop' }] }), { status: 200, headers: { 'content-type': 'application/json' } });

/** Rules a real model would follow from the tool descriptions. */
export function planTool(question) {
  const q = question.toLowerCase();
  if (/\b(my|portfolio|holdings?)\b/.test(q)) return ['get_my_portfolio', {}];
  const top = Number(q.match(/top[\s-]*(\d+)/)?.[1]) || 100;
  const pct = Number(q.match(/(\d+(?:\.\d+)?)\s*%/)?.[1]);
  if (/(fell|fall|down|drop|lost|loser)/.test(q)) return ['screen_markets', { top, ...(pct ? { max_change_24h: -pct } : {}), sort: 'change_24h_asc', limit: 10 }];
  if (/(rose|rise|up|gain|winner|pump)/.test(q)) return ['screen_markets', { top, ...(pct ? { min_change_24h: pct } : {}), sort: 'change_24h_desc', limit: 10 }];
  const coin = q.match(/(?:about|is|price of|how is|how's)\s+([a-z0-9-]+)/)?.[1] || q.split(/\s+/).pop();
  return ['get_coin', { query: coin.replace(/[^a-z0-9-]/g, '') }];
}

export function fakeToolFetch(baseFetch = globalThis.fetch) {
  return async (url, init = {}) => {
    let body;
    try { body = JSON.parse(init.body || '{}'); } catch { return baseFetch(url, init); }
    if (!String(url).endsWith('/chat/completions') || !body.tools) return baseFetch(url, init);
    const msgs = body.messages || [];
    const last = msgs[msgs.length - 1];
    if (last?.role === 'tool') {
      let result = {};
      try { result = JSON.parse(last.content); } catch { /* keep {} */ }
      if (result.error) return reply({ role: 'assistant', content: result.error });
      const n = result.rows?.length ?? 0;
      const text = result.kind === 'holdings'
        ? `You hold ${n} coins worth about ${result.total_value} ${String(result.currency).toUpperCase()} in total.`
        : n ? `${result.matched ?? n} coins match. The table lists ${n} of them, from live market data.` : 'No coins match that right now.';
      return reply({ role: 'assistant', content: text });
    }
    const question = [...msgs].reverse().find((m) => m.role === 'user')?.content || '';
    const [name, args] = planTool(String(question));
    return reply({ role: 'assistant', content: '', tool_calls: [{ id: `call_${Date.now()}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] });
  };
}
