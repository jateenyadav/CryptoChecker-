import { useEffect, useRef } from "react";
import { canAnimate, finePointer } from "./motion.js";

/**
 * A ring that trails the mouse and grows over links and buttons. The system cursor stays visible:
 * this only adds a follower. Mouse and trackpad only, never on touch or with reduced motion.
 */
export default function Cursor() {
  const ring = useRef(null);
  const dot = useRef(null);

  useEffect(() => {
    if (!canAnimate() || !finePointer()) return;
    const r = ring.current;
    const d = dot.current;
    if (!r || !d) return;
    let x = -100, y = -100, rx = -100, ry = -100, raf = 0, shown = false;
    const loop = () => {
      rx += (x - rx) * 0.18;
      ry += (y - ry) * 0.18;
      r.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
      d.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      raf = Math.abs(x - rx) + Math.abs(y - ry) > 0.1 ? requestAnimationFrame(loop) : 0;
    };
    const onMove = (e) => {
      if (e.pointerType !== "mouse") return;
      x = e.clientX;
      y = e.clientY;
      if (!shown) {
        shown = true;
        rx = x;
        ry = y;
        document.documentElement.classList.add("has-cursor");
      }
      const t = e.target instanceof Element ? e.target : null;
      const hot = t?.closest("a, button, [role='tab'], select, input, label, [data-cursor]");
      r.classList.toggle("cursor--hot", Boolean(hot));
      r.dataset.label = hot?.getAttribute?.("data-cursor") || "";
      if (!raf) raf = requestAnimationFrame(loop);
    };
    const onLeave = () => {
      shown = false;
      document.documentElement.classList.remove("has-cursor");
    };
    const onDown = () => r.classList.add("cursor--down");
    const onUp = () => r.classList.remove("cursor--down");
    document.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("pointerup", onUp);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("pointerup", onUp);
      document.documentElement.classList.remove("has-cursor");
    };
  }, []);

  return (
    <>
      <div className="cursor" ref={ring} aria-hidden="true" />
      <div className="cursor-dot" ref={dot} aria-hidden="true" />
    </>
  );
}
