import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getGlobal, getMarkets } from "../api/coingecko.js";
import { useCurrency } from "../context/CurrencyContext.jsx";
import { formatPercent, formatPrice } from "../utils/format.js";
import CandleChart from "./CandleChart.jsx";

/** Landing hero: plain copy with one live, checkable fact, and the real product (a live BTC candle chart). */
export default function Hero() {
  const { currency } = useCurrency();
  const [active, setActive] = useState(null);
  const [btc, setBtc] = useState(null);

  useEffect(() => {
    let alive = true;
    getGlobal().then((g) => alive && setActive(g?.data?.active_cryptocurrencies ?? null)).catch(() => {});
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    let alive = true;
    getMarkets({ currency, ids: ["bitcoin"], perPage: 1 }).then((r) => alive && setBtc(r?.[0] ?? null)).catch(() => {});
    return () => { alive = false; };
  }, [currency]);

  const change = btc?.price_change_percentage_24h_in_currency;
  return (
    <section className="hero" data-enter>
      <div className="hero__copy">
        <p className="hero__eyebrow">Live crypto market</p>
        <h1 className="hero__title">Check any coin in seconds.</h1>
        <p className="hero__lead">
          Prices, candlestick charts and your own watchlist, with an AI that answers market questions with a table
          of real numbers.
        </p>
        <p className="hero__fact" data-testid="hero-fact">
          <strong>{active ? active.toLocaleString() : "17,000+"}</strong> coins tracked by CoinGecko · prices refresh every 60 seconds
        </p>
        <div className="hero__cta">
          <a className="btn btn--primary btn--lg" href="#ask">Ask CryptoChecker</a>
          <Link className="btn btn--ghost btn--lg" to="/coin/bitcoin">Open the Bitcoin chart</Link>
        </div>
      </div>
      <Link to="/coin/bitcoin" className="hero__card" aria-label="Bitcoin, 7-day candlestick chart">
        <div className="hero__card-head">
          <img src={btc?.image || "/coin.svg"} alt="" width="28" height="28" />
          <span className="hero__card-name">Bitcoin <span className="muted">BTC · 7d</span></span>
          <span className="hero__card-price">{btc ? formatPrice(btc.current_price, currency) : "—"}</span>
          {change != null && <span className={"pill " + (change >= 0 ? "pill--up" : "pill--down")}>{change >= 0 ? "▲" : "▼"} {formatPercent(change)}</span>}
        </div>
        <CandleChart id="bitcoin" currency={currency} days={7} height={230} compact />
      </Link>
    </section>
  );
}
