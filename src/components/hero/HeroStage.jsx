import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getMarkets } from "../../api/coingecko.js";
import { useCurrency } from "../../context/CurrencyContext.jsx";
import { formatPercent, formatPrice } from "../../utils/format.js";
import CharReveal from "../motion/CharReveal.jsx";
import RollingNumber from "../motion/RollingNumber.jsx";
import Marquee from "../motion/Marquee.jsx";
import { canAnimate, finePointer } from "../motion/motion.js";
import { whenIntroDone } from "../motion/intro.js";

const BTC_REFRESH_MS = 60_000;
const pctOf = (c) => c?.price_change_percentage_24h_in_currency ?? c?.price_change_percentage_24h;

function Change({ value, className = "" }) {
  if (value == null) return null;
  const up = value >= 0;
  return (
    <span className={`chg ${up ? "chg--up" : "chg--down"} ${className}`.trim()}>
      <span aria-hidden="true">{up ? "▲" : "▼"}</span> {formatPercent(value)}
    </span>
  );
}

/**
 * The landing hero: a full-screen WebGL market terrain built from the live market list, with the
 * headline set large over it, the live Bitcoin price on an odometer, and a ticker along the bottom.
 */
export default function HeroStage({ coins = [], global }) {
  const { currency } = useCurrency();
  const [btc, setBtc] = useState(null);
  const [anchorIds, setAnchorIds] = useState([]);
  const [sceneState, setSceneState] = useState("loading");
  const canvasRef = useRef(null);
  const sceneRef = useRef(null);
  const labelEls = useRef(new Map());
  const sectionRef = useRef(null);

  // Bitcoin's price, refreshed every minute (the same polling the old hero had).
  useEffect(() => {
    let alive = true;
    const load = () =>
      getMarkets({ currency, ids: ["bitcoin"], perPage: 1 })
        .then((r) => alive && setBtc(r?.[0] ?? null))
        .catch(() => {});
    load();
    const id = setInterval(load, BTC_REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [currency]);

  // The WebGL scene loads as its own chunk so three.js never blocks the first paint.
  useEffect(() => {
    let alive = true;
    let cancelIntro = () => {};
    import("./MarketScene.js")
      .then(({ createMarketScene }) => {
        if (!alive || !canvasRef.current) return;
        try {
          sceneRef.current = createMarketScene(canvasRef.current, { reduced: !canAnimate() });
          setSceneState("ready");
          cancelIntro = whenIntroDone(() => sceneRef.current?.intro());
        } catch {
          setSceneState("failed");
        }
      })
      .catch(() => alive && setSceneState("failed"));
    return () => {
      alive = false;
      cancelIntro();
      sceneRef.current?.destroy();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (sceneState !== "ready" || coins.length < 5) return;
    const ids = sceneRef.current?.setData(coins) ?? [];
    setAnchorIds(ids);
  }, [coins, sceneState]);

  useEffect(() => {
    sceneRef.current?.setLabels(labelEls.current);
  }, [anchorIds]);

  // Labels stay out of the headline, the copy and the Bitcoin card: measure those boxes (relative to
  // the scene) on resize and once the fonts are in, and hand them to the scene.
  useEffect(() => {
    const section = sectionRef.current;
    if (sceneState !== "ready" || !section) return;
    const measure = () => {
      const scene = section.querySelector(".hero__scene");
      if (!scene || !sceneRef.current?.setAvoid) return;
      const o = scene.getBoundingClientRect();
      const els = section.querySelectorAll(".hero__eyebrow, .hero__title .cr__w, .hero__copy, .hero__btc");
      const rects = [...els].map((el) => {
        const r = el.getBoundingClientRect();
        return { l: r.left - o.left, r: r.right - o.left, t: r.top - o.top, b: r.bottom - o.top };
      });
      sceneRef.current.setAvoid(rects);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(section);
    let alive = true;
    document.fonts?.ready.then(() => alive && measure());
    // The copy rises in after the preloader; measure again once it has landed.
    let settle = 0;
    const cancelIntro = whenIntroDone(() => {
      settle = window.setTimeout(measure, 1800);
    });
    return () => {
      alive = false;
      cancelIntro();
      clearTimeout(settle);
      ro.disconnect();
    };
  }, [sceneState]);

  // Pointer parallax on the camera (mouse only).
  const onPointerMove = (e) => {
    if (e.pointerType !== "mouse" || !finePointer() || !sceneRef.current) return;
    const r = e.currentTarget.getBoundingClientRect();
    sceneRef.current.setPointer(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
  };

  const byId = new Map(coins.map((c) => [c.id, c]));
  const price = btc?.current_price;
  const change = pctOf(btc);
  const active = global?.active_cryptocurrencies;

  return (
    <section ref={sectionRef} className="hero ink" data-ink aria-labelledby="hero-title" onPointerMove={onPointerMove}>
      <div className={`hero__scene hero__scene--${sceneState}`} aria-hidden="true">
        <canvas ref={canvasRef} className="hero__canvas" />
        <div className="hero__labels">
          {anchorIds.map((id) => {
            const c = byId.get(id);
            const ref = (el) => (el ? labelEls.current.set(id, el) : labelEls.current.delete(id));
            if (!c) return null;
            const p = pctOf(c);
            return (
              <span key={id} ref={ref} className={`hero__tag ${p >= 0 ? "hero__tag--up" : "hero__tag--down"}`} data-on="0">
                <b>{c.symbol?.toUpperCase()}</b> {p >= 0 ? "▲" : "▼"} {formatPercent(p)}
              </span>
            );
          })}
        </div>
      </div>
      <div className="hero__veil" aria-hidden="true" />

      <div className="hero__inner wrap">
        <p className="hero__eyebrow eyebrow">
          <span className="live-dot" aria-hidden="true" /> Live market
        </p>
        <CharReveal id="hero-title" as="h1" className="hero__title" lines={["See the whole", "crypto market move."]} delay={120} />

        <div className="hero__foot">
          <div className="hero__copy" data-hero-rise>
            <p className="hero__lead">
              Each peak is one of the 30 biggest coins, as tall as its move in the last 24 hours: green if it rose, red
              if it fell. It reshapes when prices refresh.
            </p>
            <p className="hero__fact" data-testid="hero-fact">
              <strong>{active != null ? Math.round(active).toLocaleString() : "17,000+"}</strong> coins tracked · prices refresh every
              60 seconds
            </p>
            <div className="hero__cta">
              <a className="btn btn--light btn--lg" href="#markets" data-magnetic>
                <span>See every coin</span>
              </a>
              <a className="btn btn--line btn--lg" href="#ask" data-magnetic>
                <span>Ask about the market</span>
              </a>
            </div>
          </div>

          <Link to="/coin/bitcoin" className="hero__btc" data-hero-rise data-cursor="Chart">
            <span className="hero__btc-head">
              <span className="eyebrow">Bitcoin · BTC</span>
              <Change value={change} />
            </span>
            <span className="hero__btc-price">
              <RollingNumber value={price} resetKey={currency} format={(n) => formatPrice(n, currency)} showArrow delay={600} />
            </span>
            <span className="hero__btc-more">
              Open the chart <span aria-hidden="true">→</span>
            </span>
          </Link>
        </div>
      </div>

      {coins.length >= 6 && (
        <Marquee className="hero__ticker" label="Top coins ticker" speed={46}>
          {(copy) =>
            coins.slice(0, 18).map((c) => {
              const p = pctOf(c);
              return (
                <Link key={c.id} to={`/coin/${c.id}`} className="tick-item" tabIndex={copy ? -1 : undefined} data-label={c.name}>
                  <span className="tick-item__sym">{c.symbol?.toUpperCase()}</span>
                  <span className="tick-item__price">{formatPrice(c.current_price, currency)}</span>
                  <Change value={p} />
                </Link>
              );
            })
          }
        </Marquee>
      )}
    </section>
  );
}
