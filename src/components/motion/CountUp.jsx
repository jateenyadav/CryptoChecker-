import { useEffect, useLayoutEffect, useRef } from "react";
import { canAnimate } from "./motion.js";

const easeOut = (t) => 1 - Math.pow(1 - t, 3);

/**
 * A number that counts up the first time it scrolls into view, then rolls from the old value to the new one
 * when it changes. The text is written straight to the DOM in a rAF loop, so React does not re-render per frame.
 * `format(n)` turns the number into text; `from` is where the first count starts as a share of the value
 * (0.85 keeps compact units like "$3.4T" from jumping through "$12B").
 */
export default function CountUp({ value, format, from = 0, duration = 1100, className, ...rest }) {
  const ref = useRef(null);
  const st = useRef({ shown: null, raf: 0, seen: false });
  const fmtRef = useRef(format);
  useLayoutEffect(() => { fmtRef.current = format; });

  useLayoutEffect(() => {
    const el = ref.current;
    const s = st.current;
    if (!el) return;
    const fmt = (n) => fmtRef.current(n);
    cancelAnimationFrame(s.raf);
    const valid = typeof value === "number" && Number.isFinite(value);
    if (!valid || !canAnimate() || typeof IntersectionObserver === "undefined") {
      el.textContent = fmt(value);
      s.shown = valid ? value : null;
      return;
    }
    const run = (start, dur) => {
      const t0 = performance.now();
      const tick = (now) => {
        const t = Math.min(1, (now - t0) / dur);
        const v = start + (value - start) * easeOut(t);
        el.textContent = fmt(t === 1 ? value : v);
        s.shown = v;
        if (t < 1) s.raf = requestAnimationFrame(tick);
      };
      s.raf = requestAnimationFrame(tick);
    };
    if (s.seen) {
      if (s.shown === value) { el.textContent = fmt(value); return; }
      run(s.shown ?? value, 650);
      return;
    }
    // First time: show the start value, count when on screen.
    el.textContent = fmt(value * from);
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      s.seen = true;
      run(value * from, duration);
    }, { threshold: 0.2 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(s.raf); if (!s.seen) el.textContent = fmt(value); };
  }, [value, from, duration]);

  // Re-format the settled value when the formatter changes (e.g. a currency switch with the same number).
  useEffect(() => {
    const s = st.current;
    if (ref.current && s.seen && s.shown === value) ref.current.textContent = format(value);
  });

  return <span ref={ref} className={("countup " + (className || "")).trim()} {...rest} />;
}
