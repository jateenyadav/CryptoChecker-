/**
 * The page intro: the preloader calls finishIntro() when its curtain starts to lift, and the hero
 * (headline split, WebGL grow-in) waits for it. With reduced motion there is no preloader and the
 * intro counts as done from the start.
 */
let done = false;
const waiting = new Set();

export const introDone = () => done;

export function finishIntro() {
  if (done) return;
  done = true;
  document.documentElement.classList.add("intro-done");
  for (const fn of waiting) fn();
  waiting.clear();
}

/** Run fn once the intro is done (now, if it already is). Returns a cancel function. */
export function whenIntroDone(fn) {
  if (done) {
    fn();
    return () => {};
  }
  waiting.add(fn);
  return () => waiting.delete(fn);
}
