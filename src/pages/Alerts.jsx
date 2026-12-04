import { useEffect, useMemo, useState } from "react";
import { getTopCoins } from "../api/coingecko.js";
import { useAlerts } from "../context/AlertsContext.jsx";
import { useCurrency } from "../context/CurrencyContext.jsx";
import { useAccount } from "../hooks/useAccount.js";
import { usePush } from "../hooks/usePush.js";
import { formatPrice } from "../utils/format.js";
import { Spinner, ErrorMessage, EmptyState } from "../components/Status.jsx";
import { SignInPrompt } from "../components/Account.jsx";

export default function Alerts() {
  const { signedIn, pushOn } = useAccount();
  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="page-title">Price alerts</h1>
          <p className="page-sub">Our server checks your alerts every 15 minutes, even when this tab is closed, and can send a push notification.</p>
        </div>
      </header>
      {signedIn ? <AlertsBody pushOn={pushOn} /> : <SignInPrompt>Alerts run on our server, so they need an account.</SignInPrompt>}
    </>
  );
}

function PushBox({ pushOn }) {
  const push = usePush(pushOn);
  if (push.state === "checking") return null;
  if (push.state === "off") return <p className="soft-note"><span className="soft-note__dot" aria-hidden="true" /> Push notifications switch on soon. Fired alerts still show here.</p>;
  if (push.state === "unsupported") return <p className="soft-note">This browser can't receive push notifications. Fired alerts still show here.</p>;
  if (push.state === "denied") return <p className="soft-note">Notifications are blocked for this site in your browser settings. Fired alerts still show here.</p>;
  return (
    <div className="notice">
      <span>{push.state === "subscribed" ? "Push notifications are on for this browser." : "Get a push notification on this device when an alert fires."}</span>
      {push.state === "subscribed" ? (
        <button className="btn btn--sm btn--ghost" onClick={push.unsubscribe}>Turn off</button>
      ) : (
        <button className="btn btn--sm btn--primary" onClick={push.subscribe}>Turn on notifications</button>
      )}
      {push.error && <span className="form-error">{push.error}</span>}
    </div>
  );
}

function AlertsBody({ pushOn }) {
  const { currency } = useCurrency();
  const { alerts, add, adding, remove, rearm, clearTriggered, triggeredCount } = useAlerts();
  const [coins, setCoins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [formError, setFormError] = useState(null);
  const [coinId, setCoinId] = useState("bitcoin");
  const [direction, setDirection] = useState("above");
  const [target, setTarget] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    getTopCoins(currency)
      .then((data) => alive && setCoins(data || []))
      .catch((err) => alive && setError(err.message))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [currency, reload]);

  const selected = useMemo(() => coins.find((c) => c.id === coinId) || coins[0], [coins, coinId]);

  async function handleCreate(e) {
    e.preventDefault();
    if (!selected || !target) return;
    setFormError(null);
    try {
      await add({ id: selected.id, name: selected.name, symbol: selected.symbol, image: selected.image }, direction, target, currency);
      setTarget("");
    } catch (err) {
      setFormError(err?.data?.error || "Could not save the alert.");
    }
  }

  return (
    <>
      <PushBox pushOn={pushOn} />
      {triggeredCount > 0 && (
        <p><button className="btn btn--ghost btn--sm" onClick={clearTriggered}>Clear {triggeredCount} fired</button></p>
      )}
      {loading && <Spinner label="Loading coins…" />}
      {error && !loading && <ErrorMessage message={error} onRetry={() => setReload((n) => n + 1)} />}
      {!loading && !error && (
        <section className="alert-form-card">
          <form className="alert-form" onSubmit={handleCreate}>
            <label className="alert-form__field">
              <span className="converter__label">Coin</span>
              <select className="converter__select" value={coinId} onChange={(e) => setCoinId(e.target.value)} aria-label="Select coin">
                {coins.map((c) => <option key={c.id} value={c.id}>{c.symbol?.toUpperCase()} — {c.name}</option>)}
              </select>
            </label>
            <label className="alert-form__field">
              <span className="converter__label">When price is</span>
              <select className="converter__select" value={direction} onChange={(e) => setDirection(e.target.value)} aria-label="Alert direction">
                <option value="above">at or above</option>
                <option value="below">at or below</option>
              </select>
            </label>
            <label className="alert-form__field">
              <span className="converter__label">Target ({currency.toUpperCase()})</span>
              <input type="number" className="amount-input" value={target} min="0" step="any" placeholder={selected ? String(selected.current_price ?? "") : "0.00"} onChange={(e) => setTarget(e.target.value)} aria-label="Target price" />
            </label>
            <button type="submit" className="btn btn--primary" disabled={!target || adding}>Add alert</button>
          </form>
          {selected && <p className="alert-form__hint">{selected.name} is now <strong>{formatPrice(selected.current_price, currency)}</strong></p>}
          {formError && <p className="form-error" role="alert">{formError}</p>}
        </section>
      )}

      {alerts.length === 0 ? (
        <EmptyState title="No alerts yet" hint="Create your first price alert above." />
      ) : (
        <ul className="alert-list" data-testid="alert-list">
          {alerts.map((a) => (
            <li key={a.id} className={`alert-item${a.triggeredAt ? " alert-item--triggered" : ""}`}>
              <div className="alert-item__coin">
                {a.image && <img src={a.image} alt="" width={28} height={28} loading="lazy" />}
                <div>
                  <span className="alert-item__name">{a.name}</span>
                  <span className="alert-item__symbol">{a.symbol?.toUpperCase()}</span>
                </div>
              </div>
              <div className="alert-item__condition">
                <span className={`alert-badge alert-badge--${a.direction}`}>{a.direction === "above" ? "▲ above" : "▼ below"}</span>
                <strong>{formatPrice(a.target, a.currency)}</strong>
              </div>
              <div className="alert-item__status">
                {a.triggeredAt ? (
                  <span className="alert-item__fired">Fired {new Date(a.triggeredAt).toLocaleString()} at {formatPrice(a.triggeredPrice, a.currency)}</span>
                ) : (
                  <span className="alert-item__pending">Watching</span>
                )}
              </div>
              <div className="alert-item__actions">
                {a.triggeredAt && <button className="btn btn--sm btn--ghost" onClick={() => rearm(a.id)}>Re-arm</button>}
                <button className="btn btn--sm btn--danger" onClick={() => remove(a.id)} aria-label={`Remove ${a.name} alert`}>Remove</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
