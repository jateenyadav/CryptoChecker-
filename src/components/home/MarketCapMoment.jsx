import { useEffect, useRef } from "react";
import { useCurrency } from "../../context/CurrencyContext.jsx";
import { currencySymbol, formatCompact, formatPercent } from "../../utils/format.js";
import { canAnimate } from "../motion/motion.js";
import { ScrollTrigger } from "../motion/smooth.js";

const SHARE_COLORS = ["#5d86ff", "#3be39b", "#f0b54a", "#ff6b5e", "#d7dbe3", "#4fc3d9"];
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ease = (t) => 1 - Math.pow(1 - t, 3);

function split(value) {
  if (value >= 1e12) return { m: value / 1e12, unit: "T", word: "trillion" };
  if (value >= 1e9) return { m: value / 1e9, unit: "B", word: "billion" };
  return { m: value / 1e6, unit: "M", word: "million" };
}

/**
 * Scroll scene one: the section pins and, as you scroll, the total market cap counts up to its real
 * value, then the bar of market share fills coin by coin. Scrubbed by GSAP ScrollTrigger in both
 * directions. With reduced motion it is a normal section showing the final numbers.
 */
export default function MarketCapMoment({ global }) {
  const { currency } = useCurrency();
  const root = useRef(null);
  const num = useRef(null);
  const segs = useRef([]);
  const facts = useRef(null);

  const cap = global?.total_market_cap?.[currency];
  const vol = global?.total_volume?.[currency];
  const capChange = global?.market_cap_change_percentage_24h_usd;
  const shares = Object.entries(global?.market_cap_percentage ?? {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);
  const othersPct = Math.max(0, 100 - shares.reduce((s, [, v]) => s + v, 0));
  const parts = cap ? split(cap) : null;

  useEffect(() => {
    const el = root.current;
    if (!el || !cap) return;
    const target = split(cap).m;
    const setNum = (m) => {
      if (num.current) num.current.textContent = m.toFixed(2);
    };
    const setBars = (p) => {
      segs.current.forEach((s, i) => {
        if (s) s.style.transform = `scaleX(${p == null ? 1 : ease(clamp01((p - 0.42 - i * 0.045) / 0.22))})`;
      });
      if (facts.current) facts.current.style.setProperty("--p", p == null ? 1 : ease(clamp01((p - 0.72) / 0.18)));
    };
    if (!canAnimate()) {
      setNum(target);
      setBars(null);
      return;
    }
    const st = ScrollTrigger.create({
      trigger: el,
      start: "top top",
      end: "bottom bottom",
      scrub: 0.6,
      onUpdate: (self) => {
        const p = self.progress;
        setNum(target * ease(clamp01(p / 0.42)));
        setBars(p);
      },
    });
    setNum(target * ease(clamp01(st.progress / 0.42)));
    setBars(st.progress);
    return () => st.kill();
  }, [cap]);

  if (!parts) return <section className="capm capm--empty ink" data-ink aria-hidden="true" />;
  const sym = currencySymbol(currency);

  return (
    <section className="capm ink" data-ink ref={root} aria-labelledby="capm-title">
      <div className="capm__pin">
        <div className="wrap capm__inner">
          <p className="eyebrow">The whole market, right now</p>
          <h2 id="capm-title" className="capm__title">
            Every coin added together is worth
          </h2>
          <p className="capm__num">
            <span className="sr-only">
              {sym}
              {parts.m.toFixed(2)} {parts.word}
            </span>
            <span aria-hidden="true">
              <span className="capm__sym">{sym}</span>
              <span ref={num}>{parts.m.toFixed(2)}</span>
              <span className="capm__unit">{parts.unit}</span>
            </span>
          </p>

          <div className="capm__share">
            <p className="capm__share-title">Who holds that value</p>
            <div className="capm__bar" role="img" aria-label={"Share of total market cap: " + shares.map(([k, v]) => `${k.toUpperCase()} ${v.toFixed(1)}%`).join(", ") + `, others ${othersPct.toFixed(1)}%`}>
              {shares.map(([k, v], i) => (
                <span key={k} className="capm__seg" style={{ flexGrow: v }}>
                  <span className="capm__seg-fill" ref={(n) => (segs.current[i] = n)} style={{ background: SHARE_COLORS[i] }} />
                </span>
              ))}
              <span className="capm__seg capm__seg--rest" style={{ flexGrow: othersPct }}>
                <span className="capm__seg-fill" ref={(n) => (segs.current[shares.length] = n)} />
              </span>
            </div>
            <ul className="capm__legend">
              {shares.map(([k, v], i) => (
                <li key={k}>
                  <i style={{ background: SHARE_COLORS[i] }} aria-hidden="true" />
                  {k.toUpperCase()} <b>{v.toFixed(1)}%</b>
                </li>
              ))}
              <li>
                <i className="capm__rest-dot" aria-hidden="true" />
                Everything else <b>{othersPct.toFixed(1)}%</b>
              </li>
            </ul>
          </div>

          <dl className="capm__facts" ref={facts}>
            <div>
              <dt>Traded in 24 hours</dt>
              <dd>{formatCompact(vol, currency)}</dd>
            </div>
            <div>
              <dt>Market cap, 24h</dt>
              <dd className={capChange >= 0 ? "chg--up" : "chg--down"}>
                <span aria-hidden="true">{capChange >= 0 ? "▲ " : "▼ "}</span>
                {formatPercent(capChange)}
              </dd>
            </div>
            <div>
              <dt>Coins tracked</dt>
              <dd>{global?.active_cryptocurrencies?.toLocaleString() ?? "—"}</dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}
