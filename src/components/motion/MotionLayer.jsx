import { useEffect } from "react";
import { canAnimate, finePointer } from "./motion.js";

/**
 * One delegated pointer and scroll handler for the whole app:
 *  - [data-magnetic] buttons pull toward the cursor (up to 10px) and spring back on leave
 *  - the floating nav gets .is-scrolled once the page moves, and turns light-on-ink over [data-ink] bands
 *  - a thin bar at the top tracks scroll progress
 * Pointer effects only run with a mouse or trackpad and without reduced motion; writes are batched in rAF.
 */
export default function MotionLayer() {
  useEffect(() => {
    const root = document.documentElement;
    let raf = 0;
    let last = null;
    let mag = null;

    const resetMag = (el) => {
      el.style.setProperty("--mgx", "0px");
      el.style.setProperty("--mgy", "0px");
      el.classList.remove("is-magnet");
    };

    const apply = () => {
      raf = 0;
      const e = last;
      if (!e) return;
      const t = e.target instanceof Element ? e.target : null;
      const next = t?.closest("[data-magnetic]") ?? null;
      if (mag && mag !== next) resetMag(mag);
      mag = next;
      if (mag && !mag.disabled) {
        const r = mag.getBoundingClientRect();
        const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
        const dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
        mag.style.setProperty("--mgx", `${(dx * 10).toFixed(1)}px`);
        mag.style.setProperty("--mgy", `${(dy * 7).toFixed(1)}px`);
        mag.classList.add("is-magnet");
      }
    };

    const onMove = (e) => {
      if (e.pointerType && e.pointerType !== "mouse") return;
      last = e;
      if (!raf) raf = requestAnimationFrame(apply);
    };
    const onLeave = () => {
      if (mag) resetMag(mag);
      mag = null;
    };

    const pointerOn = canAnimate() && finePointer();
    if (pointerOn) {
      document.addEventListener("pointermove", onMove, { passive: true });
      document.addEventListener("pointerleave", onLeave);
      window.addEventListener("blur", onLeave);
    }

    let sraf = 0;
    const onScroll = () => {
      if (sraf) return;
      sraf = requestAnimationFrame(() => {
        sraf = 0;
        const y = window.scrollY;
        const max = root.scrollHeight - window.innerHeight;
        root.style.setProperty("--scroll", max > 0 ? Math.min(1, y / max).toFixed(4) : "0");
        root.classList.toggle("is-scrolled", y > 24);
        const probe = 36;
        let onInk = false;
        for (const el of document.querySelectorAll("[data-ink]")) {
          const r = el.getBoundingClientRect();
          if (r.top <= probe && r.bottom >= probe) {
            onInk = true;
            break;
          }
        }
        root.classList.toggle("nav-on-ink", onInk);
      });
    };
    onScroll();
    const kick = setInterval(onScroll, 1000); // routes swap content without a scroll event
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    return () => {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(sraf);
      clearInterval(kick);
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("blur", onLeave);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return <div className="scroll-progress" aria-hidden="true" />;
}
