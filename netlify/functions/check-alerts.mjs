// Netlify Scheduled Function: checks every armed price alert every 15 minutes and sends Web Push.
// Runs only on the published production deploy (Netlify does not run schedules on drafts/previews).
// Needs MONGODB_URI; push also needs VAPID_PUBLIC_KEY + VAPID_PRIVATE_KEY. Missing → it logs and exits.
import { connectDb, mongoCache } from '../../server/lib/db.js';
import { log } from '../../server/lib/http.js';
import { createMarket } from '../../server/market.js';
import { checkAlerts, pushConfig, webPushSender } from '../../server/alerts.js';

process.env.MONGODB_DB ||= 'cryptochecker';

export default async () => {
  if (!process.env.MONGODB_URI) {
    log('info', { job: 'check-alerts', skipped: 'no MONGODB_URI' });
    return new Response('skipped: no database', { status: 200 });
  }
  const started = Date.now();
  await connectDb();
  const result = await checkAlerts({ market: createMarket({ shared: mongoCache() }), send: webPushSender(pushConfig()), budgetMs: 20000 });
  log('info', { job: 'check-alerts', push: Boolean(pushConfig()), ms: Date.now() - started, ...result });
  return Response.json(result);
};

export const config = { schedule: '*/15 * * * *' };
