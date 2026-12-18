import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getTrending } from "../../api/coingecko.js";
import CoinMark from "../CoinMark.jsx";

/** The coins most searched on CoinGecko today, as a numbered list. */
export default function TrendingList() {
  const [coins, setCoins] = useState([]);

  useEffect(() => {
    let alive = true;
    getTrending()
      .then((res) => alive && setCoins((res.coins ?? []).slice(0, 7)))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  return (
    <aside className="trend" aria-labelledby="trend-title">
      <p className="eyebrow">Searched most today</p>
      <h2 id="trend-title" className="trend__title">
        What people are looking up
      </h2>
      {coins.length === 0 ? (
        <p className="trend__empty">The list shows up here once CoinGecko answers.</p>
      ) : (
        <ol className="trend__list">
          {coins.map(({ item }, i) => {
            const chg = item.data?.price_change_percentage_24h?.usd;
            const up = chg >= 0;
            return (
              <li key={item.id}>
                <Link to={`/coin/${item.id}`} className="trend__row" data-label={item.name}>
                  <span className="trend__n" aria-hidden="true">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <CoinMark src={item.small} symbol={item.symbol} id={item.id} size={30} />
                  <span className="trend__who">
                    <span className="trend__name">{item.name}</span>
                    <span className="trend__sym">
                      {item.symbol?.toUpperCase()}
                      {item.market_cap_rank ? ` · #${item.market_cap_rank}` : ""}
                    </span>
                  </span>
                  {chg != null && (
                    <span className={`chg ${up ? "chg--up" : "chg--down"}`}>
                      <span aria-hidden="true">{up ? "▲" : "▼"}</span> {Math.abs(chg).toFixed(1)}%
                      <span className="sr-only">{up ? " up" : " down"} today</span>
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </aside>
  );
}
