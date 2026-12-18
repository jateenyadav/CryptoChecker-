import { useEffect, useRef } from "react";
import { canAnimate } from "./motion.js";
import { onScrollVelocity } from "./smooth.js";

/**
 * An endless marquee that speeds up and skews with scroll velocity, then eases back to its base drift.
 * The content is drawn twice for a seamless loop; the copy is hidden from assistive tech and tab order.
 * Pauses on hover/focus; with reduced motion it stays still and scrolls sideways by hand.
 */
export default function Marquee({ children, speed = 40, reverse = false, className = "", label }) {
  const track = useRef(null);
  const wrap = useRef(null);

  useEffect(() => {
    const el = track.current;
    if (!el || !canAnimate()) return;
    let x = 0, vel = 0, skew = 0, raf = 0, last = performance.now(), paused = false, visible = true;
    const dir = reverse ? 1 : -1;
    const off = onScrollVelocity((v) => {
      vel = Math.max(-60, Math.min(60, v));
    });
    const frame = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const half = el.scrollWidth / 2 || 1;
      const boost = Math.abs(vel) * 0.9;
      if (!paused) x += dir * (speed + boost * 14) * dt;
      if (x <= -half) x += half;
      if (x > 0) x -= half;
      skew += (Math.max(-12, Math.min(12, vel * -0.35)) - skew) * 0.12;
      vel *= 0.9;
      el.style.transform = `translate3d(${x.toFixed(2)}px,0,0) skewX(${skew.toFixed(2)}deg)`;
      raf = visible ? requestAnimationFrame(frame) : 0;
    };
    raf = requestAnimationFrame(frame);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    });
    io.observe(wrap.current);
    const w = wrap.current;
    const pause = () => (paused = true);
    const resume = () => (paused = false);
    w.addEventListener("pointerenter", pause);
    w.addEventListener("pointerleave", resume);
    w.addEventListener("focusin", pause);
    w.addEventListener("focusout", resume);
    return () => {
      off();
      cancelAnimationFrame(raf);
      io.disconnect();
      w.removeEventListener("pointerenter", pause);
      w.removeEventListener("pointerleave", resume);
      w.removeEventListener("focusin", pause);
      w.removeEventListener("focusout", resume);
    };
  }, [speed, reverse]);

  return (
    <div className={("marquee " + className).trim()} ref={wrap} role={label ? "region" : undefined} aria-label={label}>
      <div className="marquee__track" ref={track}>
        <div className="marquee__group">{children(false)}</div>
        <div className="marquee__group" aria-hidden="true">{children(true)}</div>
      </div>
    </div>
  );
}
