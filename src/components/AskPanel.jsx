import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client.js";
import { useAccount } from "../hooks/useAccount.js";
import { useCurrency } from "../context/CurrencyContext.jsx";
import { formatPercent, formatPrice } from "../utils/format.js";
import { SignInPrompt } from "./Account.jsx";

const EXAMPLES = ["Which top-50 coins fell over 5% today?", "Top 20 gainers over 3% today", "How is my portfolio doing?", "How is solana"];

/** "Ask CryptoChecker": the AI agent. Numbers in the table come from live market data, not the model. */
export default function AskPanel() {
  const { aiOn, signedIn, ready } = useAccount();
  const { currency } = useCurrency();
  const [question, setQuestion] = useState("");
  const [state, setState] = useState({ status: "idle" });

  async function ask(q) {
    const text = (q ?? question).trim();
    if (text.length < 3) return;
    setQuestion(text);
    setState({ status: "loading" });
    try {
      setState({ status: "done", data: await api("/ai/ask", { method: "POST", body: { question: text, currency }, timeoutMs: 20000 }), q: text });
    } catch (err) {
      setState({ status: "error", error: err.message });
    }
  }

  return (
    <section className="ask" aria-labelledby="ask-title" id="ask">
      <div className="ask__head">
        <h2 id="ask-title" className="ask__title">Ask CryptoChecker</h2>
        <span className="ask__tag">AI agent · live data</span>
      </div>
      {!ready ? null : !aiOn ? (
        <p className="soft-note" data-testid="ai-soon"><span className="soft-note__dot" aria-hidden="true" /> AI switches on soon. Prices, charts and your lists work already.</p>
      ) : !signedIn ? (
        <SignInPrompt>Ask about the market in plain English. The AI needs an account so each person gets a fair daily limit.</SignInPrompt>
      ) : (
        <>
          <form className="ask__form" onSubmit={(e) => { e.preventDefault(); ask(); }}>
            <input className="input ask__input" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="e.g. Which top-50 coins fell over 5% today?" aria-label="Your question" maxLength={300} />
            <button className="btn btn--primary" disabled={state.status === "loading" || question.trim().length < 3}>{state.status === "loading" ? "Checking…" : "Ask"}</button>
          </form>
          <div className="ask__examples">
            {EXAMPLES.map((ex) => (
              <button key={ex} type="button" className="chip" onClick={() => ask(ex)} disabled={state.status === "loading"}>{ex}</button>
            ))}
          </div>
        </>
      )}
      {state.status === "error" && <p className="form-error" role="alert">{state.error}</p>}
      {state.status === "done" && <Answer data={state.data} />}
    </section>
  );
}

function Answer({ data }) {
  const t = data.table;
  const cur = t?.currency || "usd";
  const cell = (col, v) => {
    if (v === null || v === undefined) return "—";
    if (col === "Price" || col === "Value") return formatPrice(v, cur);
    if (col.endsWith("%") && col !== "Weight %") return <span className={v >= 0 ? "is-up" : "is-down"}>{v >= 0 ? "▲" : "▼"} {formatPercent(v)}</span>;
    if (col === "Weight %") return `${v.toFixed(1)}%`;
    return v;
  };
  return (
    <div className="ask__answer" data-testid="ai-answer">
      <p className="ask__text">{data.text}</p>
      {t && (
        <div className="table-wrap">
          <table className="coin-table coin-table--compact" data-testid="ai-table">
            <thead><tr>{t.columns.map((c, i) => <th key={c} className={i > 1 || (t.kind === "holdings" && i > 0) ? "num" : undefined}>{c}</th>)}</tr></thead>
            <tbody>
              {t.rows.map((row, r) => (
                <tr key={t.ids[r]}>
                  {row.map((v, i) => {
                    const isName = (t.kind === "holdings" && i === 0) || (t.kind !== "holdings" && i === 1);
                    return (
                      <td key={i} className={isName ? undefined : "num"}>
                        {isName ? <Link to={`/coin/${t.ids[r]}`}>{v}</Link> : cell(t.columns[i], v)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="ask__meta">
        {data.disclaimer} Numbers from CoinGecko via the {data.tools.map((s) => s.tool).join(", ") || "no"} tool. {data.remaining} AI questions left today.
      </p>
    </div>
  );
}
