/**
 * Motion helpers shared by the motion layer. No dependencies: CSS does the animating, these only decide
 * whether motion is allowed and hand out the house easing.
 */
export const EASE = "cubic-bezier(0.2, 0.7, 0.2, 1)";

const mq = (q) => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(q).matches;

/** True unless the visitor asked for reduced motion. */
export const canAnimate = () => !mq("(prefers-reduced-motion: reduce)");

/** Pointer effects (spotlight, tilt, magnetic) only make sense with a mouse or trackpad. */
export const finePointer = () => mq("(hover: hover) and (pointer: fine)");

/**
 * Mark <html> before the first render so CSS can gate entrance animations on `.motion`.
 * Without JS (or with reduced motion) the class is never added and every element stays visible.
 */
export function bootMotion() {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.toggle("motion", canAnimate());
  root.classList.toggle("pointer-fine", canAnimate() && finePointer());
}
