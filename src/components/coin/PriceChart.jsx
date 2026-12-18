import { useEffect, useId, useMemo, useRef, useState } from "react";
import { getCoinChart } from "../../api/coingecko.js";
import { formatPrice, formatPercent } from "../../utils/format.js";
import { Spinner, ErrorMessage } from "../Status.jsx";

const PAD_T = 30;
const PAD_B = 34;

function fmtWhen(t, days) {
  const d = new Date(t);
  if (days <= 1) return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (days <= 30) return d.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  return d.toLocaleDateString([], { year: "numeric", month: "short", day: "numeric" });
}

function fmtTick(t, days) {
  const d = new Date(t);
  if (days <= 1) return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (days <= 90) return d.toLocaleDateString([], { month: "short", day: "numeric" });
  return d.toLocaleDateString([], { month: "short", year: "2-digit" });
}

/**
 * Line and area price chart drawn in SVG. The line draws itself in when the data arrives,
 * a crosshair eases after the pointer, and a tooltip gives the time, the price and the change since
 * the start of the range (with an arrow, never colour alone). Arrow keys step through the points.
 */
export default function PriceChart({ id, currency, days, height = 400, name = "Price" }) {
  const box = useRef(null);
  const crossRef = useRef(null);
  const tipRef = useRef(null);
  const dotRef = useRef(null);
  const anim = useRef({ x: 0, y: 0, tx: 0, ty: 0, raf: 0, on: false });
  const gradId = useId().replace(/:/g, "");
  const [w, setW] = useState(0);
  const [state, setState] = useState({ status: "loading", points: [] });
  const [reload, setReload] = useState(0);
  const [idx, setIdx] = useState(null);

  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, status: "loading" }));
    getCoinChart(id, { currency, days })
      .then((res) => {
        if (!alive) return;
        const points = (res?.prices ?? []).filter((p) => Array.isArray(p) && Number.isFinite(p[1]));
        setState({ status: "done", points });
        setIdx(null);
      })
      .catch((err) => alive && setState({ status: "error", error: err.message, points: [] }));
    return () => {
      alive = false;
    };
  }, [id, currency, days, reload]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setW(Math.round(el.clientWidth));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const geo = useMemo(() => {
    const pts = state.points;
    if (pts.length < 2 || !w) return null;
    const t0 = pts[0][0];
    const t1 = pts[pts.length - 1][0];
    let lo = Infinity, hi = -Infinity, loI = 0, hiI = 0;
    pts.forEach(([, p], i) => {
      if (p < lo) { lo = p; loI = i; }
      if (p > hi) { hi = p; hiI = i; }
    });
    const span = hi - lo || Math.abs(hi) * 0.01 || 1;
    const top = hi + span * 0.1;
    const bot = lo - span * 0.1;
    const X = (t) => ((t - t0) / (t1 - t0 || 1)) * w;
    const Y = (p) => PAD_T + (1 - (p - bot) / (top - bot)) * (height - PAD_T - PAD_B);
    const xy = pts.map(([t, p]) => [X(t), Y(p)]);
    const line = xy.map(([x, y], i) => (i ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1)).join("");
    const area = `${line}L${w} ${height - PAD_B}L0 ${height - PAD_B}Z`;
    const first = pts[0][1];
    const last = pts[pts.length - 1][1];
    const yTicks = [0.15, 0.5, 0.85].map((k) => {
      const v = bot + (top - bot) * (1 - k);
      return { v, y: Y(v) };
    });
    const xTicks = [0.08, 0.36, 0.64, 0.92].map((k) => {
      const t = t0 + (t1 - t0) * k;
      return { t, x: X(t) };
    });
    return { xy, line, area, lo, hi, loI, hiI, first, last, yTicks, xTicks, change: ((last - first) / first) * 100 };
  }, [state.points, w, height]);

  // Ease the crosshair and tooltip toward the active point.
  useEffect(() => {
    const a = anim.current;
    const step = () => {
      a.x += (a.tx - a.x) * 0.28;
      a.y += (a.ty - a.y) * 0.28;
      const settled = Math.abs(a.tx - a.x) < 0.2 && Math.abs(a.ty - a.y) < 0.2;
      if (settled) { a.x = a.tx; a.y = a.ty; }
      if (crossRef.current) crossRef.current.style.transform = `translateX(${a.x}px)`;
      if (dotRef.current) dotRef.current.style.transform = `translate(${a.x}px, ${a.y}px)`;
      const tip = tipRef.current;
      if (tip && box.current) {
        const tw = tip.offsetWidth || 180;
        const left = a.x + 16 + tw > box.current.clientWidth ? a.x - tw - 16 : a.x + 16;
        tip.style.transform = `translate(${Math.max(0, left)}px, ${Math.max(4, Math.min(a.y - 40, height - PAD_B - 90))}px)`;
      }
      a.raf = settled ? 0 : requestAnimationFrame(step);
    };
    if (idx == null || !geo) return;
    const [x, y] = geo.xy[Math.min(idx, geo.xy.length - 1)];
    a.tx = x;
    a.ty = y;
    const reduce = !document.documentElement.classList.contains("motion");
    if (!a.on || reduce) { a.x = x; a.y = y; a.on = true; }
    cancelAnimationFrame(a.raf);
    a.raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(a.raf);
  }, [idx, geo, height]);

  const pick = (clientX) => {
    if (!geo || !box.current) return;
    const x = clientX - box.current.getBoundingClientRect().left;
    const xs = geo.xy;
    let lo = 0, hi = xs.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (xs[mid][0] < x) lo = mid; else hi = mid;
    }
    setIdx(Math.abs(xs[lo][0] - x) < Math.abs(xs[hi][0] - x) ? lo : hi);
  };

  const onKey = (e) => {
    if (!geo) return;
    const n = geo.xy.length;
    const cur = idx ?? n - 1;
    const by = e.shiftKey ? 10 : 1;
    let next = null;
    if (e.key === "ArrowLeft") next = Math.max(0, cur - by);
    else if (e.key === "ArrowRight") next = Math.min(n - 1, cur + by);
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = n - 1;
    else if (e.key === "Escape") { setIdx(null); return; }
    if (next != null) { e.preventDefault(); setIdx(next); }
  };

  const active = idx != null && geo ? state.points[Math.min(idx, state.points.length - 1)] : null;
  const activeChange = active ? ((active[1] - geo.first) / geo.first) * 100 : null;
  const up = geo ? geo.change >= 0 : true;
  const summary = geo
    ? `${name} price chart. From ${formatPrice(geo.first, currency)} to ${formatPrice(geo.last, currency)}, ${up ? "up" : "down"} ${formatPercent(Math.abs(geo.change)).replace(/^[+-]/, "")}. High ${formatPrice(geo.hi, currency)}, low ${formatPrice(geo.lo, currency)}. Use the arrow keys to read each point.`
    : `${name} price chart`;
  const dataKey = `${id}-${currency}-${days}-${state.points.length}-${state.points[0]?.[0] ?? 0}`;

  return (
    <figure className={`pc ${up ? "pc--up" : "pc--down"}`} data-testid="price-chart">
      <div
        className={"pc__box" + (active ? " is-active" : "")}
        ref={box}
        style={{ height }}
        tabIndex={0}
        role="img"
        aria-label={summary}
        onPointerMove={(e) => pick(e.clientX)}
        onPointerDown={(e) => pick(e.clientX)}
        onPointerLeave={() => setIdx(null)}
        onKeyDown={onKey}
        onBlur={() => setIdx(null)}
        data-cursor="Read"
      >
        {geo && (
          <svg className="pc__svg" width={w} height={height} viewBox={`0 0 ${w} ${height}`} aria-hidden="true" key={dataKey}>
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="currentColor" stopOpacity="0.22" />
                <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>
            {geo.yTicks.map((t) => (
              <line key={t.y} className="pc__grid" x1="0" x2={w} y1={t.y} y2={t.y} />
            ))}
            <line className="pc__base" x1="0" x2={w} y1={height - PAD_B} y2={height - PAD_B} />
            <path className="pc__area" d={geo.area} fill={`url(#${gradId})`} />
            <path className="pc__line" d={geo.line} pathLength="1" />
            <g className="pc__mark pc__mark--hi" transform={`translate(${geo.xy[geo.hiI][0]} ${geo.xy[geo.hiI][1]})`}>
              <circle r="4" />
            </g>
            <g className="pc__mark pc__mark--lo" transform={`translate(${geo.xy[geo.loI][0]} ${geo.xy[geo.loI][1]})`}>
              <circle r="4" />
            </g>
            <line ref={crossRef} className="pc__cross" x1="0" x2="0" y1={PAD_T - 12} y2={height - PAD_B} />
            <circle ref={dotRef} className="pc__dot" r="6" cx="0" cy="0" />
          </svg>
        )}
        {geo && (
          <div className="pc__labels" aria-hidden="true" key={"l" + dataKey}>
            {geo.yTicks.map((t) => (
              <span key={t.y} className="pc__ylab" style={{ top: t.y }}>
                {formatPrice(t.v, currency)}
              </span>
            ))}
            {geo.xTicks.map((t) => (
              <span key={t.x} className="pc__xlab" style={{ left: t.x }}>
                {fmtTick(t.t, days)}
              </span>
            ))}
            <span className="pc__flag pc__flag--hi" style={{ left: Math.min(Math.max(geo.xy[geo.hiI][0], 60), w - 60), top: geo.xy[geo.hiI][1] - 24 }}>
              High {formatPrice(geo.hi, currency)}
            </span>
            <span className="pc__flag pc__flag--lo" style={{ left: Math.min(Math.max(geo.xy[geo.loI][0], 60), w - 60), top: geo.xy[geo.loI][1] + 12 }}>
              Low {formatPrice(geo.lo, currency)}
            </span>
          </div>
        )}
        <div className="pc__tip" ref={tipRef} aria-hidden="true">
          {active && (
            <>
              <span className="pc__tip-when">{fmtWhen(active[0], days)}</span>
              <span className="pc__tip-price">{formatPrice(active[1], currency)}</span>
              <span className={`pc__tip-chg ${activeChange >= 0 ? "chg--up" : "chg--down"}`}>
                {activeChange >= 0 ? "▲" : "▼"} {formatPercent(activeChange)} <em>since start</em>
              </span>
            </>
          )}
        </div>
        {state.status === "loading" && (
          <div className="pc__overlay">
            <Spinner label="Loading chart…" />
          </div>
        )}
        {state.status === "error" && (
          <div className="pc__overlay">
            <ErrorMessage message={state.error} onRetry={() => setReload((n) => n + 1)} />
          </div>
        )}
      </div>
      <p className="sr-only" aria-live="polite">
        {active ? `${fmtWhen(active[0], days)}: ${formatPrice(active[1], currency)}, ${activeChange >= 0 ? "up" : "down"} ${Math.abs(activeChange).toFixed(2)}% since the start of the range` : ""}
      </p>
    </figure>
  );
}
