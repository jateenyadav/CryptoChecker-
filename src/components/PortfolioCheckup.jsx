import { useState } from "react";
import { api } from "../api/client.js";
import { useAccount } from "../hooks/useAccount.js";
import { useCurrency } from "../context/CurrencyContext.jsx";
import { SignInPrompt } from "./Account.jsx";

const RISK = { low: "Low", medium: "Medium", high: "High" };

/** AI portfolio check-up: measured diversification numbers + a zod-checked AI review. */
export default function PortfolioCheckup() {
  const { aiOn, signedIn } = useAccount();
  const { currency } = useCurrency();
  const [state, setState] = useState({ status: "idle" });

  async function run() {
    setState({ status: "loading" });
    try {
      setState({ status: "done", data: await api("/ai/portfolio-checkup", { method: "POST", body: { currency }, timeoutMs: 20000 }) });
    } catch (err) {
      setState({ status: "error", error: err.message });
    }
  }

  return (
    <section className="ai-insight" aria-labelledby="checkup-title">
      <div className="ai-insight__head">
        <h2 id="checkup-title" className="ai-insight__title">AI portfolio check-up</h2>
        {aiOn && signedIn && (
          <button className="btn btn--primary" onClick={run} disabled={state.status === "loading"}>
            {state.status === "loading" ? "Checking…" : "Check my portfolio"}
          </button>
        )}
      </div>
      {!aiOn ? (
        <p className="soft-note" data-testid="ai-soon"><span className="soft-note__dot" aria-hidden="true" /> AI switches on soon. Your holdings and live values work already.</p>
      ) : !signedIn ? (
        <SignInPrompt>Get a plain-English review of diversification and risk. Needs an account.</SignInPrompt>
      ) : state.status === "idle" ? (
        <p className="ai-insight__hint">Measures how spread out your holdings are, then the AI explains the risk in plain words.</p>
      ) : null}
      {state.status === "error" && <p className="form-error" role="alert">{state.error}</p>}
      {state.status === "done" && <Result data={state.data} />}
    </section>
  );
}

function Result({ data }) {
  const { metrics: m, review } = data;
  return (
    <div className="checkup" data-testid="checkup">
      <div className="checkup__tiles">
        <div className="tile tile--blue"><span className="tile__label">Diversification</span><span className="tile__value">{review.diversification.score}/10</span><span className="tile__sub">≈ {m.effective_coins} coins' worth of spread</span></div>
        <div className={`tile tile--${review.risk.level === "high" ? "coral" : review.risk.level === "medium" ? "amber" : "teal"}`}><span className="tile__label">Risk</span><span className="tile__value">{RISK[review.risk.level]}</span><span className="tile__sub">Rule-based band: {RISK[m.risk_band]}</span></div>
        <div className="tile tile--teal"><span className="tile__label">Biggest position</span><span className="tile__value">{m.biggest.weight}%</span><span className="tile__sub">{m.biggest.name}</span></div>
        <div className="tile tile--amber"><span className="tile__label">Stablecoins</span><span className="tile__value">{m.stablecoin_share}%</span><span className="tile__sub">BTC + ETH {m.btc_eth_share}%</span></div>
      </div>
      <p className="checkup__summary">{review.summary}</p>
      <ul className="checkup__points">
        <li><strong>Diversification:</strong> {review.diversification.comment}</li>
        <li><strong>Risk:</strong> {review.risk.comment}</li>
        {review.points.map((p) => <li key={p}>{p}</li>)}
      </ul>
      <p className="ask__meta">{data.disclaimer} {data.remaining} AI requests left today.</p>
    </div>
  );
}
