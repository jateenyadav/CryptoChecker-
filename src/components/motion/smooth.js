import Lenis from "lenis";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { canAnimate } from "./motion.js";

gsap.registerPlugin(ScrollTrigger);

let lenis = null;
let tick = null;
const velocityListeners = new Set();

/**
 * Smooth scrolling (Lenis) wired into GSAP's ticker so ScrollTrigger scrubs stay in step with it.
 * Off under reduced motion: the page then scrolls natively and every scroll scene shows its end state.
 */
export function startSmooth() {
  if (lenis || typeof window === "undefined" || !canAnimate()) return;
  lenis = new Lenis({ lerp: 0.1, smoothWheel: true, anchors: { offset: -88 } });
  lenis.on("scroll", (l) => {
    ScrollTrigger.update();
    for (const fn of velocityListeners) fn(l.velocity);
  });
  tick = (time) => lenis?.raf(time * 1000);
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);
}

export function stopSmooth() {
  if (!lenis) return;
  gsap.ticker.remove(tick);
  lenis.destroy();
  lenis = null;
  tick = null;
}

export const getLenis = () => lenis;

/** Subscribe to scroll velocity (px per frame, signed). Returns an unsubscribe function. */
export function onScrollVelocity(fn) {
  velocityListeners.add(fn);
  return () => velocityListeners.delete(fn);
}

/** Jump to the top on a route change (no smooth glide between pages). */
export function scrollToTop() {
  if (lenis) lenis.scrollTo(0, { immediate: true, force: true });
  else window.scrollTo(0, 0);
}

/** Lock or unlock page scrolling (menus, preloader). */
export function lockScroll(locked) {
  if (lenis) (locked ? lenis.stop() : lenis.start());
  document.documentElement.classList.toggle("scroll-locked", locked);
}

export { gsap, ScrollTrigger };
