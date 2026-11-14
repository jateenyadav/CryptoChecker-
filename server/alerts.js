// Server-side price alerts. netlify/functions/check-alerts.mjs runs checkAlerts() every 15 minutes.
// Web Push needs VAPID_PUBLIC_KEY + VAPID_PRIVATE_KEY in the environment. Without them alerts still
// trigger (and show in the app), but no push is sent and the subscribe button is hidden.

import { sendNotification } from 'web-push';
import { models } from './models.js';
import { formatMoney } from './format.js';
import { log } from './lib/http.js';

export function pushConfig(env = process.env) {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey, subject: env.VAPID_SUBJECT?.trim() || 'mailto:alerts@cryptochecker.example' };
}

/** Real sender (web-push). Returns null when VAPID keys are missing, so callers can switch push off cleanly. */
export function webPushSender(config = pushConfig()) {
  if (!config) return null;
  return (subscription, payload) =>
    sendNotification(subscription, JSON.stringify(payload), {
      vapidDetails: { subject: config.subject, publicKey: config.publicKey, privateKey: config.privateKey },
      TTL: 6 * 3600,
      timeout: 4000,
    });
}

const crossed = (a, price) => (a.direction === 'above' ? price >= a.target : price <= a.target);

/**
 * Check every armed alert against live prices (one CoinGecko call per currency, ≤ 200 coins each).
 * @param {{market: ReturnType<import('./market.js').createMarket>, send?: Function|null, limit?: number, budgetMs?: number}} opts
 */
export async function checkAlerts({ market, send = null, limit = 1000, budgetMs = 20000 }) {
  const { Alert, PushSub } = models();
  const deadline = Date.now() + budgetMs;
  const armed = await Alert.find({ triggeredAt: null }).sort({ updatedAt: 1 }).limit(limit).lean();
  const out = { checked: 0, triggered: 0, pushed: 0, removedSubscriptions: 0, skipped: 0 };
  const byCurrency = new Map();
  for (const a of armed) {
    if (!byCurrency.has(a.currency)) byCurrency.set(a.currency, []);
    byCurrency.get(a.currency).push(a);
  }
  for (const [currency, list] of byCurrency) {
    const ids = [...new Set(list.map((a) => a.coinId))];
    const prices = {};
    for (let i = 0; i < ids.length; i += 200) {
      if (Date.now() > deadline) break;
      Object.assign(prices, await market.price(ids.slice(i, i + 200), currency).catch((err) => { log('warn', { msg: 'alert prices failed', currency, detail: String(err?.message) }); return {}; }));
    }
    for (const a of list) {
      const price = prices[a.coinId]?.[currency];
      if (typeof price !== 'number') { out.skipped++; continue; }
      out.checked++;
      if (!crossed(a, price)) continue;
      // Only the first run to flip it wins, so a user never gets the same alert twice.
      const flipped = await Alert.findOneAndUpdate({ _id: a._id, triggeredAt: null }, { $set: { triggeredAt: new Date(), triggeredPrice: price } }, { returnDocument: 'after' });
      if (!flipped) continue;
      out.triggered++;
      if (!send || Date.now() > deadline) continue;
      const subs = await PushSub.find({ userId: a.userId }).lean();
      const payload = {
        title: `${a.name || a.coinId} is ${a.direction} ${formatMoney(a.target, currency)}`,
        body: `Now ${formatMoney(price, currency)}. Your CryptoChecker alert has fired and is now paused.`,
        url: `/coin/${a.coinId}`,
        tag: `alert-${a._id}`,
      };
      let sent = 0;
      for (const s of subs) {
        try {
          await send({ endpoint: s.endpoint, keys: s.keys }, payload);
          sent++;
          out.pushed++;
        } catch (err) {
          if (err?.statusCode === 404 || err?.statusCode === 410) {
            await PushSub.deleteOne({ _id: s._id }); // the browser dropped this subscription
            out.removedSubscriptions++;
          } else log('warn', { msg: 'push failed', status: err?.statusCode, detail: String(err?.message).slice(0, 120) });
        }
      }
      if (sent) await Alert.updateOne({ _id: a._id }, { $set: { pushedAt: new Date() } });
    }
  }
  return out;
}
