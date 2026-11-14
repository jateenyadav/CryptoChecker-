import { createServer } from 'node:http';
import { fixtureFetch } from '../dev/market-fixture.mjs';

/** A local HTTP server that speaks the CoinGecko fixture, for code that builds its own fetch (the Netlify handler). */
export async function startFakeCoinGecko() {
  const f = fixtureFetch();
  const server = createServer(async (req, res) => {
    const out = await f(`http://x/api/v3${req.url}`);
    res.writeHead(out.status, { 'content-type': 'application/json' });
    res.end(await out.text());
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${server.address().port}`, calls: f.calls, close: () => new Promise((ok) => server.close(ok)) };
}
