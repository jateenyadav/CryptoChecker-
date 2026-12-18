import { useEffect, useRef, useState } from "react";
import { canAnimate } from "./motion.js";
import { finishIntro } from "./intro.js";
import { gsap, lockScroll } from "./smooth.js";

const SEEN_KEY = "cryptochecker:intro";

function shouldShow() {
  if (!canAnimate()) return false;
  try {
    return sessionStorage.getItem(SEEN_KEY) !== "1";
  } catch {
    return true;
  }
}

/**
 * First-visit preloader: a counter runs to 100 while the first market data loads (it never waits
 * longer than about two seconds), then the ink curtain lifts with a clip-path wipe and hands over
 * to the hero. Shown once per browser session, never with reduced motion.
 */
export default function Preloader() {
  const [show] = useState(shouldShow);
  const root = useRef(null);
  const num = useRef(null);
  const bar = useRef(null);

  useEffect(() => {
    if (!show) {
      finishIntro();
      return;
    }
    lockScroll(true);
    const counter = { v: 0 };
    let ready = false;
    const onReady = () => (ready = true);
    window.addEventListener("cc:data-ready", onReady, { once: true });

    const tl = gsap.timeline();
    tl.to(counter, {
      v: 86,
      duration: 1.1,
      ease: "power2.out",
      onUpdate: () => {
        if (num.current) num.current.textContent = String(Math.round(counter.v)).padStart(3, "0");
        if (bar.current) bar.current.style.transform = `scaleX(${counter.v / 100})`;
      },
    });
    // Hold at 86 until data lands (or 0.9 s more at most), then finish.
    const waitStart = performance.now();
    const finish = () => {
      gsap.to(counter, {
        v: 100,
        duration: 0.45,
        ease: "power3.inOut",
        onUpdate: () => {
          if (num.current) num.current.textContent = String(Math.round(counter.v)).padStart(3, "0");
          if (bar.current) bar.current.style.transform = `scaleX(${counter.v / 100})`;
        },
        onComplete: lift,
      });
    };
    const poll = () => {
      if (ready || performance.now() - waitStart > 900) finish();
      else gsap.delayedCall(0.08, poll);
    };
    tl.call(poll);

    function lift() {
      try {
        sessionStorage.setItem(SEEN_KEY, "1");
      } catch {
        /* private mode */
      }
      const el = root.current;
      if (!el) return;
      finishIntro();
      lockScroll(false);
      gsap.to(el.querySelectorAll(".pre__line > span"), { yPercent: -110, duration: 0.55, ease: "power3.in", stagger: 0.04 });
      gsap.fromTo(
        el,
        { clipPath: "inset(0% 0% 0% 0%)" },
        { clipPath: "inset(0% 0% 100% 0%)", duration: 1.05, ease: "expo.inOut", delay: 0.25, onComplete: () => el.remove() }
      );
    }

    return () => {
      tl.kill();
      window.removeEventListener("cc:data-ready", onReady);
      lockScroll(false);
    };
  }, [show]);

  if (!show) return null;
  return (
    <div className="pre" ref={root} aria-hidden="true">
      <div className="pre__top">
        <span className="pre__line"><span>CryptoChecker</span></span>
        <span className="pre__line pre__muted"><span>Loading the market</span></span>
      </div>
      <div className="pre__bottom">
        <span className="pre__line pre__count"><span ref={num}>000</span></span>
        <span className="pre__bar"><span ref={bar} /></span>
      </div>
    </div>
  );
}
