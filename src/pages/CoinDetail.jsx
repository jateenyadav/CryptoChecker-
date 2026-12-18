import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { getCoin } from "../api/coingecko.js";
import { useCurrency } from "../context/CurrencyContext.jsx";
import { useWatchlist } from "../context/WatchlistContext.jsx";
import { usePortfolio } from "../context/PortfolioContext.jsx";
import CandleChart from "../components/CandleChart.jsx";
import PriceChart from "../components/coin/PriceChart.jsx";
import CoinMark from "../components/CoinMark.jsx";
import { Spinner, ErrorMessage } from "../components/Status.jsx";
import { formatPrice, formatCompact, formatPercent, formatNumber } from "../utils/format.js";
import RollingNumber from "../components/motion/RollingNumber.jsx";
import CharReveal from "../components/motion/CharReveal.jsx";
import { useInView } from "../components/motion/useInView.js";

const PRICE_REFRESH_MS = 60_000;

const RANGES = [
  { label: "24h", days: 1 },
  { label: "7d", days: 7 },
  { label: "14d", days: 14 },
  { label: "30d", days: 30 },
  { label: "90d", days: 90 },
  { label: "1y", days: 365 },
];

function formatDate(value) {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function Change({ value, label }) {
  if (value == null) return null;
  const up = value >= 0;
  return (
    <span className={`chg chg--pill ${up ? "chg--up" : "chg--down"}`}>
      <span aria-hidden="true">{up ? "▲" : "▼"}</span> {formatPercent(value)}
      {label && <span className="chg__label"> {label}</span>}
    </span>
  );
}

function SupplyBar({ pct, symbol }) {
  const ref = useRef(null);
  const seen = useInView(ref);
  return (
    <div className={"cd-supply" + (seen ? " is-in" : "")} ref={ref}>
      <div className="cd-supply__head">
        <span>Circulating supply, as a share of the maximum</span>
        <strong>{pct}%</strong>
      </div>
      <div className="cd-supply__bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${pct}% of the maximum ${symbol} supply is in circulation`}>
        <span className="cd-supply__fill" style={{ "--pct": pct / 100 }} />
      </div>
    </div>
  );
}

function Stage({ children }) {
  return (
    <section className="cd-stage ink" data-ink>
      <div className="wrap">{children}</div>
    </section>
  );
}

export default function CoinDetail() {
  const { id } = useParams();
  const { currency } = useCurrency();
  const { isWatched, toggle } = useWatchlist();
  const { has: inPortfolio, setHolding, remove } = usePortfolio();

  const [coin, setCoin] = useState(null);
  const [days, setDays] = useState(7);
  const [view, setView] = useState("line");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [amount, setAmount] = useState("");

  const loadCoin = useCallback(() => {
    setLoading(true);
    setError(null);
    getCoin(id)
      .then((data) => setCoin(data))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    getCoin(id)
      .then((data) => alive && setCoin(data))
      .catch((err) => alive && setError(err.message))
      .finally(() => alive && setLoading(false));
    // Keep the headline price live; failures here are silent because the page already has data.
    const timer = setInterval(() => {
      getCoin(id).then((data) => alive && setCoin(data)).catch(() => {});
    }, PRICE_REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [id]);

  if (loading && !coin) {
    return (
      <Stage>
        <div className="cd-wait">
          <Spinner label="Loading coin…" />
        </div>
      </Stage>
    );
  }
  if (error) {
    return (
      <Stage>
        <Link to="/" className="cd-back">← All coins</Link>
        <div className="cd-wait">
          <ErrorMessage message={error} onRetry={loadCoin} />
        </div>
      </Stage>
    );
  }
  if (!coin) return null;

  const md = coin.market_data ?? {};
  const price = md.current_price?.[currency];
  const change24h = md.price_change_percentage_24h_in_currency?.[currency];
  const change7d = md.price_change_percentage_7d_in_currency?.[currency];
  const watched = isWatched(coin.id);
  const owned = inPortfolio(coin.id);
  const sym = coin.symbol?.toUpperCase();

  const circulating = md.circulating_supply ?? 0;
  const maxSupply = md.max_supply;
  const supplyPct = maxSupply && maxSupply > 0 ? Math.min(100, Math.round((circulating / maxSupply) * 100)) : null;

  const homepage = coin.links?.homepage?.find((u) => u);
  const explorer = coin.links?.blockchain_site?.find((u) => u);
  const subreddit = coin.links?.subreddit_url;

  const portfolioCoin = {
    id: coin.id,
    name: coin.name,
    symbol: coin.symbol,
    image: coin.image?.small ?? coin.image?.thumb ?? coin.image?.large,
  };

  const handleAddHolding = (e) => {
    e.preventDefault();
    const numeric = Number(amount);
    if (numeric > 0) {
      setHolding(portfolioCoin, numeric);
      setAmount("");
    }
  };

  const stats = [
    { label: "Market cap", value: formatCompact(md.market_cap?.[currency], currency) },
    { label: "Volume, 24h", value: formatCompact(md.total_volume?.[currency], currency) },
    { label: "High, 24h", value: formatPrice(md.high_24h?.[currency], currency) },
    { label: "Low, 24h", value: formatPrice(md.low_24h?.[currency], currency) },
    { label: "All-time high", value: formatPrice(md.ath?.[currency], currency), sub: formatDate(md.ath_date?.[currency]) },
    { label: "All-time low", value: formatPrice(md.atl?.[currency], currency), sub: formatDate(md.atl_date?.[currency]) },
    { label: "Circulating supply", value: `${formatNumber(Math.round(circulating))} ${sym}` },
    { label: "Max supply", value: maxSupply ? `${formatNumber(Math.round(maxSupply))} ${sym}` : "No cap" },
  ];

  return (
    <article className="cd">
      <Stage>
        <Link to="/" className="cd-back" data-label="Market">
          ← All coins
        </Link>
        <header className="cd-head">
          <p className="cd-id eyebrow">
            <CoinMark src={coin.image?.large} symbol={coin.symbol} id={coin.id} size={36} />
            {coin.market_cap_rank && <span>Rank #{coin.market_cap_rank}</span>}
            <span aria-hidden="true">·</span>
            <span>
              {sym} / {currency.toUpperCase()}
            </span>
          </p>
          <CharReveal key={coin.id} as="h1" className="cd-name" text={coin.name} step={30} />
          <div className="cd-price">
            <RollingNumber className="cd-price__num" value={price} resetKey={currency} format={(n) => formatPrice(n, currency)} />
            <span className="cd-price__chg">
              <Change value={change24h} label="24h" />
              <Change value={change7d} label="7d" />
            </span>
          </div>
          <button
            data-magnetic
            className={"btn btn--lg cd-watch" + (watched ? " btn--light is-on" : " btn--line")}
            onClick={() => toggle(portfolioCoin)}
            aria-pressed={watched}
          >
            <span aria-hidden="true">{watched ? "★" : "☆"}</span> {watched ? "On your watchlist" : "Add to watchlist"}
          </button>
        </header>

        <div className="cd-chartbar">
          <div className="seg" role="tablist" aria-label="Chart time range">
            {RANGES.map((r) => (
              <button
                key={r.days}
                role="tab"
                aria-selected={days === r.days}
                className={"seg__btn" + (days === r.days ? " is-on" : "")}
                onClick={() => setDays(r.days)}
              >
                {r.label}
              </button>
            ))}
          </div>
          <div className="seg seg--small" role="group" aria-label="Chart type">
            <button className={"seg__btn" + (view === "line" ? " is-on" : "")} aria-pressed={view === "line"} onClick={() => setView("line")}>
              Line
            </button>
            <button className={"seg__btn" + (view === "candles" ? " is-on" : "")} aria-pressed={view === "candles"} onClick={() => setView("candles")}>
              Candles
            </button>
          </div>
        </div>

        <div className="cd-chart">
          {view === "line" ? (
            <PriceChart id={coin.id} currency={currency} days={days} name={coin.name} />
          ) : (
            <CandleChart id={coin.id} currency={currency} days={days} height={400} tone="ink" />
          )}
        </div>
      </Stage>

      <section className="cd-body" aria-labelledby="cd-numbers">
        <div className="wrap">
          <header className="sec-head sec-head--row">
            <p className="eyebrow">{coin.name} in numbers</p>
            <h2 id="cd-numbers" className="sec-title">
              The figures that matter
            </h2>
          </header>
          <dl className="cd-stats">
            {stats.map((s) => (
              <div className="cd-stat" key={s.label}>
                <dt>{s.label}</dt>
                <dd>
                  {s.value}
                  {s.sub && <small>{s.sub}</small>}
                </dd>
              </div>
            ))}
          </dl>

          {supplyPct != null && <SupplyBar pct={supplyPct} symbol={sym} />}

          <div className="cd-split">
            <div className="cd-hold">
              <form className="holding-form" onSubmit={handleAddHolding}>
                <label className="cd-hold__label" htmlFor="holding-amount">
                  Add {sym} to your portfolio
                </label>
                <p className="cd-hold__hint">Enter how much you hold. It stays on this device unless you sign in.</p>
                <div className="holding-form__row">
                  <input
                    id="holding-amount"
                    type="number"
                    min="0"
                    step="any"
                    inputMode="decimal"
                    className="input"
                    placeholder={`Amount of ${sym}`}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                  <button type="submit" className="btn btn--primary" disabled={!(Number(amount) > 0)}>
                    Add
                  </button>
                  {owned && (
                    <button type="button" className="btn btn--ghost" onClick={() => remove(coin.id)}>
                      Remove
                    </button>
                  )}
                </div>
                {owned && <p className="holding-form__hint">Already in your portfolio.</p>}
              </form>

              {(homepage || explorer || subreddit) && (
                <ul className="cd-links">
                  {homepage && (
                    <li>
                      <a href={homepage} target="_blank" rel="noreferrer">
                        Website <span aria-hidden="true">↗</span>
                      </a>
                    </li>
                  )}
                  {explorer && (
                    <li>
                      <a href={explorer} target="_blank" rel="noreferrer">
                        Block explorer <span aria-hidden="true">↗</span>
                      </a>
                    </li>
                  )}
                  {subreddit && (
                    <li>
                      <a href={subreddit} target="_blank" rel="noreferrer">
                        Reddit <span aria-hidden="true">↗</span>
                      </a>
                    </li>
                  )}
                </ul>
              )}
            </div>

            {coin.description?.en && (
              <section className="cd-about" aria-labelledby="cd-about-title">
                <h2 id="cd-about-title">About {coin.name}</h2>
                <div
                  className="cd-about__text"
                  // CoinGecko returns sanitized HTML for descriptions.
                  dangerouslySetInnerHTML={{
                    __html: coin.description.en.split(". ").slice(0, 4).join(". ") + ".",
                  }}
                />
              </section>
            )}
          </div>
        </div>
      </section>
    </article>
  );
}
