import { Link } from "react-router-dom";
import Sparkline from "./Sparkline.jsx";
import RollingNumber from "./motion/RollingNumber.jsx";
import CoinMark from "./CoinMark.jsx";
import { useWatchlist } from "../context/WatchlistContext.jsx";
import { useCurrency } from "../context/CurrencyContext.jsx";
import { formatPrice, formatCompact, formatPercent } from "../utils/format.js";

function PercentCell({ value, className = "" }) {
  if (value == null) return <td className={`num muted ${className}`}>—</td>;
  const up = value >= 0;
  return (
    <td className={`num ${up ? "up" : "down"} ${className}`}>
      <span className="pct">
        <span className="pct__arrow" aria-hidden="true">{up ? "▲" : "▼"}</span>
        {formatPercent(value)}
      </span>
    </td>
  );
}

export default function CoinRow({ coin, rank }) {
  const { currency } = useCurrency();
  const { isWatched, toggle } = useWatchlist();
  const watched = isWatched(coin.id);

  return (
    <tr className="coin-row">
      <td className="coin-row__star">
        <button
          className={"star" + (watched ? " star--on" : "")}
          aria-pressed={watched}
          aria-label={watched ? `Remove ${coin.name} from watchlist` : `Add ${coin.name} to watchlist`}
          onClick={(e) => {
            e.preventDefault();
            toggle(coin.id);
          }}
          title={watched ? "Remove from watchlist" : "Add to watchlist"}
        >
          {watched ? "★" : "☆"}
        </button>
      </td>
      <td className="num muted coin-row__rank">{rank ?? coin.market_cap_rank ?? "—"}</td>
      <td className="coin-row__name">
        <Link to={`/coin/${coin.id}`} className="coin-link" data-label={coin.name}>
          <CoinMark src={coin.image} symbol={coin.symbol} id={coin.id} size={28} />
          <span className="coin-link__text">
            <span className="coin-link__name">{coin.name}</span>
            <span className="coin-link__sym">{coin.symbol?.toUpperCase()}</span>
          </span>
        </Link>
      </td>
      <td className="num coin-row__price">
        <RollingNumber value={coin.current_price} resetKey={currency} format={(n) => formatPrice(n, currency)} />
      </td>
      <PercentCell value={coin.price_change_percentage_1h_in_currency} className="coin-row__1h hide-md" />
      <PercentCell value={coin.price_change_percentage_24h_in_currency} className="coin-row__24h" />
      <PercentCell value={coin.price_change_percentage_7d_in_currency} className="coin-row__7d" />
      <td className="num hide-sm">{formatCompact(coin.market_cap, currency)}</td>
      <td className="coin-row__spark hide-sm hide-md">
        <Sparkline data={coin.sparkline_in_7d?.price} width={128} height={40} label={`${coin.name}, 7 day price trend`} />
      </td>
    </tr>
  );
}
