import { flushSync } from "react-dom";
import { canAnimate, EASE } from "./motion.js";

/**
 * Run a theme change inside a View Transition that reveals the new theme as a circle growing from the
 * button. Falls back to an instant switch without the API or with reduced motion.
 */
export function switchThemeWithReveal(event, apply) {
  if (typeof document === "undefined" || !document.startViewTransition || !canAnimate()) {
    apply();
    return;
  }
  const r = event?.currentTarget?.getBoundingClientRect?.();
  const x = r ? r.left + r.width / 2 : window.innerWidth - 40;
  const y = r ? r.top + r.height / 2 : 32;
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  const vt = document.startViewTransition(() => flushSync(apply));
  vt.ready
    .then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 700, easing: EASE, pseudoElement: "::view-transition-new(root)" }
      );
    })
    .catch(() => {});
}
