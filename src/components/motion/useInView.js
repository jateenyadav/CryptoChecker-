import { useEffect, useState } from "react";

/**
 * True once the element has scrolled into view (then stays true). One shared IntersectionObserver
 * serves every caller. Without IntersectionObserver (old browsers, tests) it is true straight away.
 */
const callbacks = new WeakMap();
let observer = null;

function getObserver() {
  if (observer || typeof IntersectionObserver === "undefined") return observer;
  observer = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        callbacks.get(e.target)?.();
        observer.unobserve(e.target);
        callbacks.delete(e.target);
      }
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.01 }
  );
  return observer;
}

export function useInView(ref) {
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === "undefined");
  useEffect(() => {
    const el = ref.current;
    const io = getObserver();
    if (!el || !io || seen) return;
    callbacks.set(el, () => setSeen(true));
    io.observe(el);
    return () => {
      io.unobserve(el);
      callbacks.delete(el);
    };
  }, [ref, seen]);
  return seen;
}
