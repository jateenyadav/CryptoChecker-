// Mongo models (database `cryptochecker`). Created lazily so the app runs with no database at all.

import mongoose from 'mongoose';

const model = (name, schema) => mongoose.models[name] || mongoose.model(name, schema);
const coinFields = {
  userId: { type: String, required: true, index: true },
  coinId: { type: String, required: true },
  symbol: { type: String, default: '' },
  name: { type: String, default: '' },
  image: { type: String, default: '' },
};

export function models() {
  const watchSchema = new mongoose.Schema({ ...coinFields }, { timestamps: true });
  watchSchema.index({ userId: 1, coinId: 1 }, { unique: true });

  const holdingSchema = new mongoose.Schema({ ...coinFields, amount: { type: Number, required: true, min: 0 } }, { timestamps: true });
  holdingSchema.index({ userId: 1, coinId: 1 }, { unique: true });

  const alertSchema = new mongoose.Schema({
    ...coinFields,
    direction: { type: String, enum: ['above', 'below'], required: true },
    target: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'usd' },
    triggeredAt: { type: Date, default: null },
    triggeredPrice: { type: Number, default: null },
    pushedAt: { type: Date, default: null },
  }, { timestamps: true });
  alertSchema.index({ triggeredAt: 1, currency: 1 }); // the scheduled check reads armed alerts per currency

  const pushSchema = new mongoose.Schema({
    userId: { type: String, required: true, index: true },
    endpoint: { type: String, required: true, unique: true },
    keys: { p256dh: { type: String, required: true }, auth: { type: String, required: true } },
  }, { timestamps: true });

  return {
    Watch: model('Watch', watchSchema),
    Holding: model('Holding', holdingSchema),
    Alert: model('Alert', alertSchema),
    PushSub: model('PushSub', pushSchema),
  };
}

export const coinView = (d) => ({ coinId: d.coinId, symbol: d.symbol, name: d.name, image: d.image });
export const watchView = (d) => ({ ...coinView(d), addedAt: d.createdAt });
export const holdingView = (d) => ({ ...coinView(d), amount: d.amount, updatedAt: d.updatedAt });
export const alertView = (d) => ({ id: String(d._id), ...coinView(d), direction: d.direction, target: d.target, currency: d.currency, createdAt: d.createdAt, triggeredAt: d.triggeredAt, triggeredPrice: d.triggeredPrice });
