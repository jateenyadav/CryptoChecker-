// Small server-side money formatter for push messages.
export function formatMoney(value, currency = 'usd') {
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value);
  const digits = n >= 1 ? 2 : n >= 0.01 ? 4 : 8;
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: currency.toUpperCase(), maximumFractionDigits: digits }).format(n);
  } catch {
    return `${n.toFixed(digits)} ${currency.toUpperCase()}`;
  }
}
