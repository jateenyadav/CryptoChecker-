import { useEffect, useMemo, useRef } from "react";
import { Link } from "react-router-dom";
import { useCurrency } from "../../context/CurrencyContext.jsx";
import { formatCompact, formatPercent, formatPrice } from "../../utils/format.js";
import CoinMark from "../CoinMark.jsx";
import Sparkline from "../Sparkline.jsx";
import RollingNumber from "../motion/RollingNumber.jsx";
import { canAnimate } from "../motion/motion.js";
import { ScrollTrigger } from "../motion/smooth.js";

const pctOf = (c) => c.price_change_percentage_24h_in_currency ?? c.price_change_percentage_24h;
const TONES = ["ink", "cobalt", "paper", "ink", "cobalt"];

/**
 * Today's five biggest moves (up or down) among the coins on the page, as full-width cards that stack
 * on top of each other while you scroll: each card sticks, and the one underneath sinks back a little.
 * Uses the market list Home already loaded, so no extra requests.
 */
export default function BiggestMoves({ coins = [] }) {
  const { currency } = useCurrency();
  const list = useRef(null);

  const moves = useMemo(
    () =>
      coins
        .filter((c) => typeof pctOf(c) === "number")
        .sort((a, b) => Math.abs(pctOf(b)) - Math.abs(pctOf(a)))
        .slice(0, 5),
    [coins]
  );

  useEffect(() => {
    const el = list.current;
    if (!el || !canAnimate() || moves.length < 2) return;
    const cards = [...el.querySelectorAll(".move")];
    const triggers = cards.slice(0, -1).map((card, i) =>
      ScrollTrigger.create({
        trigger: cards[i + 1],
        start: "top bottom",
        end: "top 20%",
        scrub: true,
        onUpdate: (self) => {
          const p = self.progress;
          card.style.setProperty("--sink", p.toFixed(3));
        },
      })
    );
    return () => triggers.forEach((t) => t.kill());
  }, [moves.length]);

  if (moves.length === 0) return null;

  return (
    <section className="moves" aria-labelledby="moves-title">
      <div className="wrap">
        <header className="sec-head">
          <p className="eyebrow">Last 24 hours</p>
          <h2 id="moves-title" className="sec-title">
            Today&rsquo;s five biggest moves
          </h2>
          <p className="sec-sub">The coins on this page that moved most since yesterday, up or down.</p>
        </header>
        <ol className="moves__list" ref={list}>
          {moves.map((c, i) => {
            const p = pctOf(c);
            const up = p >= 0;
            return (
              <li key={c.id} className={`move move--${TONES[i]}`} style={{ "--i": i }}>
                <div className="move__top">
                  <span className="move__idx">
                    {String(i + 1).padStart(2, "0")} <span aria-hidden="true">/</span> 05
                  </span>
                  <span className="move__rank">Rank #{c.market_cap_rank ?? "—"}</span>
                </div>
                <div className="move__body">
                  <div className="move__who">
                    <CoinMark src={c.image} symbol={c.symbol} id={c.id} size={56} />
                    <h3 className="move__name">{c.name}</h3>
                    <span className="move__sym">{c.symbol?.toUpperCase()}</span>
                  </div>
                  <p className={`move__pct ${up ? "chg--up" : "chg--down"}`}>
                    <span className="move__arrow" aria-hidden="true">
                      {up ? "▲" : "▼"}
                    </span>
                    {formatPercent(p)}
                    <span className="sr-only">{up ? " up" : " down"} in 24 hours</span>
                  </p>
                </div>
                <div className="move__foot">
                  <dl className="move__facts">
                    <div>
                      <dt>Price</dt>
                      <dd>
                        <RollingNumber value={c.current_price} resetKey={currency} format={(n) => formatPrice(n, currency)} />
                      </dd>
                    </div>
                    <div>
                      <dt>Market cap</dt>
                      <dd>{formatCompact(c.market_cap, currency)}</dd>
                    </div>
                  </dl>
                  <Sparkline className="move__spark" data={c.sparkline_in_7d?.price} width={520} height={120} strokeWidth={2.5} label={`${c.name}, 7 day price trend`} />
                  <Link to={`/coin/${c.id}`} className="move__link" data-label={c.name} data-magnetic>
                    <span>Open {c.symbol?.toUpperCase()}</span> <span aria-hidden="true">→</span>
                  </Link>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
