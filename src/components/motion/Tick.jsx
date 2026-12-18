import { useEffect, useRef } from "react";

/**
 * Wraps a live value and flashes it green (up) or red (down) when it changes.
 * `resetKey` (e.g. the currency) marks a change that is not a price move, so it does not flash.
 * The flash is a CSS animation on a class; colour is never the only signal (the table also shows the sign).
 */
export default function Tick({ value, resetKey, children, className = "" }) {
  const ref = useRef(null);
  const prev = useRef({ value, resetKey });

  useEffect(() => {
    const p = prev.current;
    prev.current = { value, resetKey };
    const el = ref.current;
    if (!el || p.resetKey !== resetKey || p.value == null || value == null || p.value === value) return;
    const dir = value > p.value ? "tick--up" : "tick--down";
    el.classList.remove("tick--up", "tick--down");
    void el.offsetWidth; // restart the animation if it is already running
    el.classList.add(dir);
    const done = () => el.classList.remove(dir);
    el.addEventListener("animationend", done, { once: true });
    return () => el.removeEventListener("animationend", done);
  }, [value, resetKey]);

  return <span ref={ref} className={("tick " + className).trim()}>{children}</span>;
}
