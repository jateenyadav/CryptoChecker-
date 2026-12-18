import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { useCurrency } from "../../context/CurrencyContext.jsx";
import { formatCompact, formatPercent, formatPrice } from "../../utils/format.js";
import CoinMark from "../CoinMark.jsx";
import Sparkline from "../Sparkline.jsx";
import RollingNumber from "../motion/RollingNumber.jsx";
import { canAnimate } from "../motion/motion.js";
import { ScrollTrigger } from "../motion/smooth.js";

function Pct({ label, value }) {
  if (value == null) return null;
  const up = value >= 0;
  return (
    <div>
      <dt>{label}</dt>
      <dd className={up ? "chg--up" : "chg--down"}>
        <span aria-hidden="true">{up ? "▲ " : "▼ "}</span>
        {formatPercent(value)}
      </dd>
    </div>
  );
}

/**
 * Scroll scene two: the ten biggest coins on one long rail. On wide screens the section pins and
 * vertical scrolling slides the rail sideways (GSAP ScrollTrigger scrub). On phones and with reduced
 * motion it is a plain row you swipe, with snap points.
 */
export default function TopTenRail({ coins = [] }) {
  const { currency } = useCurrency();
  const root = useRef(null);
  const track = useRef(null);
  const bar = useRef(null);
  const top = coins.slice(0, 10);

  useEffect(() => {
    const el = root.current;
    const tr = track.current;
    if (!el || !tr || top.length === 0) return;
    const mq = window.matchMedia("(min-width: 760px)");
    let st = null;
    const setup = () => {
      st?.kill();
      st = null;
      el.style.height = "";
      tr.style.transform = "";
      el.classList.remove("rail--pinned");
      if (!canAnimate() || !mq.matches) return;
      el.classList.add("rail--pinned");
      const distance = Math.max(0, tr.scrollWidth - window.innerWidth);
      el.style.height = `${distance + window.innerHeight}px`;
      st = ScrollTrigger.create({
        trigger: el,
        start: "top top",
        end: "bottom bottom",
        scrub: 0.5,
        onUpdate: (self) => {
          tr.style.transform = `translate3d(${(-self.progress * distance).toFixed(1)}px,0,0)`;
          if (bar.current) bar.current.style.transform = `scaleX(${self.progress.toFixed(4)})`;
        },
      });
      ScrollTrigger.refresh();
    };
    setup();
    let lastW = window.innerWidth;
    let t = 0;
    const onResize = () => {
      if (window.innerWidth === lastW) return;
      lastW = window.innerWidth;
      clearTimeout(t);
      t = setTimeout(setup, 150);
    };
    window.addEventListener("resize", onResize);
    mq.addEventListener("change", setup);
    return () => {
      st?.kill();
      clearTimeout(t);
      window.removeEventListener("resize", onResize);
      mq.removeEventListener("change", setup);
    };
  }, [top.length]);

  if (top.length === 0) return null;

  return (
    <section className="rail" ref={root} aria-labelledby="rail-title">
      <div className="rail__pin">
        <div className="rail__track" ref={track}>
          <header className="rail__intro">
            <p className="eyebrow">Top ten by market cap</p>
            <h2 id="rail-title" className="sec-title">
              The ten biggest coins, side by side
            </h2>
            <p className="sec-sub">Price, the last seven days and how each one moved. Keep scrolling to go along the row.</p>
          </header>
          <ol className="rail__list">
            {top.map((c, i) => (
              <li key={c.id} className="rail-card">
                <Link to={`/coin/${c.id}`} className="rail-card__link" data-label={c.name} data-cursor="Open">
                  <span className="rail-card__rank" aria-hidden="true">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="rail-card__who">
                    <CoinMark src={c.image} symbol={c.symbol} id={c.id} size={40} />
                    <span>
                      <span className="rail-card__name">{c.name}</span>
                      <span className="rail-card__sym">{c.symbol?.toUpperCase()}</span>
                    </span>
                  </span>
                  <span className="rail-card__price">
                    <RollingNumber value={c.current_price} resetKey={currency} format={(n) => formatPrice(n, currency)} />
                  </span>
                  <Sparkline className="rail-card__spark" data={c.sparkline_in_7d?.price} width={360} height={130} strokeWidth={2.25} label={`${c.name}, 7 day price trend`} />
                  <dl className="rail-card__facts">
                    <Pct label="24h" value={c.price_change_percentage_24h_in_currency ?? c.price_change_percentage_24h} />
                    <Pct label="7d" value={c.price_change_percentage_7d_in_currency} />
                    <div>
                      <dt>Market cap</dt>
                      <dd>{formatCompact(c.market_cap, currency)}</dd>
                    </div>
                  </dl>
                </Link>
              </li>
            ))}
          </ol>
        </div>
        <div className="rail__progress" aria-hidden="true">
          <span ref={bar} />
        </div>
      </div>
    </section>
  );
}
