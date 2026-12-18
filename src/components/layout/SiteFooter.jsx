import { Link } from "react-router-dom";
import { getLenis } from "../motion/smooth.js";

const COLS = [
  {
    title: "Market",
    links: [
      { to: "/", label: "All coins" },
      { to: "/heatmap", label: "Heatmap" },
      { to: "/compare", label: "Compare coins" },
      { to: "/converter", label: "Converter" },
    ],
  },
  {
    title: "Yours",
    links: [
      { to: "/watchlist", label: "Watchlist" },
      { to: "/portfolio", label: "Portfolio" },
      { to: "/alerts", label: "Price alerts" },
    ],
  },
  {
    title: "Popular",
    links: [
      { to: "/coin/bitcoin", label: "Bitcoin" },
      { to: "/coin/ethereum", label: "Ethereum" },
      { to: "/coin/solana", label: "Solana" },
    ],
  },
];

/** The closing ink band: one big plain sentence, the link columns, the credits and a giant wordmark. */
export default function SiteFooter() {
  return (
    <footer className="foot ink" data-ink>
      <div className="wrap">
        <div className="foot__top">
          <p className="foot__say">
            Check the price.
            <br />
            <span>Then make your own call.</span>
          </p>
          <button
            type="button"
            className="btn btn--light btn--lg foot__up"
            data-magnetic
            onClick={() => {
              const lenis = getLenis();
              if (lenis) lenis.scrollTo(0, { duration: 1.6 });
              else window.scrollTo({ top: 0 });
            }}
          >
            Back to the top <span aria-hidden="true">↑</span>
          </button>
        </div>

        <div className="foot__cols">
          {COLS.map((c) => (
            <nav key={c.title} className="foot__col" aria-label={c.title}>
              <p className="foot__h">{c.title}</p>
              <ul>
                {c.links.map((l) => (
                  <li key={l.to}>
                    <Link to={l.to} className="foot__link">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
          <div className="foot__col foot__col--note">
            <p className="foot__h">Where the numbers come from</p>
            <p>
              Prices and market data from{" "}
              <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">
                CoinGecko
              </a>
              . Candles drawn with{" "}
              <a href="https://www.tradingview.com/lightweight-charts/" target="_blank" rel="noreferrer">
                TradingView Lightweight Charts
              </a>
              . Prices refresh once a minute.
            </p>
            <p className="foot__warn">Not financial advice.</p>
          </div>
        </div>
      </div>
      <p className="foot__word" aria-hidden="true">
        CryptoChecker
      </p>
    </footer>
  );
}
