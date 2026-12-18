import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { canAnimate } from "./motion.js";
import { gsap } from "./smooth.js";

function labelFor(a, href) {
  const own = a.getAttribute("data-label");
  if (own) return own;
  if (href === "/") return "Market";
  const coin = href.match(/^\/coin\/([^/?#]+)/);
  if (coin) return decodeURIComponent(coin[1]).replace(/-/g, " ");
  const seg = href.split(/[/?#]/)[1] || "";
  return seg.charAt(0).toUpperCase() + seg.slice(1);
}

/**
 * Page transitions: clicking an internal link drops an ink panel over the page (clip-path wipe up from
 * the bottom) carrying the destination's name, the route changes underneath, and the panel lifts away.
 * Back/forward and programmatic navigation just change page. Off with reduced motion.
 */
export default function PageTransition() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const panel = useRef(null);
  const label = useRef(null);
  const covering = useRef(false);

  useEffect(() => {
    if (!canAnimate()) return;
    const onClick = (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!a || a.target === "_blank" || a.hasAttribute("download") || a.hasAttribute("data-no-transition")) return;
      const href = a.getAttribute("href");
      if (!href || !href.startsWith("/") || href.startsWith("//")) return;
      const url = new URL(href, window.location.origin);
      if (url.pathname === window.location.pathname) return;
      e.preventDefault();
      const el = panel.current;
      if (!el || covering.current) return;
      covering.current = true;
      if (label.current) label.current.textContent = labelFor(a, url.pathname);
      el.hidden = false;
      gsap.killTweensOf(el);
      gsap.fromTo(el, { clipPath: "inset(100% 0% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: 0.55, ease: "expo.inOut", onComplete: () => navigate(url.pathname + url.search + url.hash) });
      gsap.fromTo(label.current, { yPercent: 110 }, { yPercent: 0, duration: 0.6, ease: "expo.out", delay: 0.25 });
    };
    // Capture phase: React Router's <Link> handles the click at the React root (before a bubbling
    // document listener), so we must see it first and take over the navigation.
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [navigate]);

  useEffect(() => {
    const el = panel.current;
    if (!el || !covering.current) return;
    const id = setTimeout(() => {
      gsap.to(label.current, { yPercent: -110, duration: 0.45, ease: "expo.in" });
      gsap.to(el, {
        clipPath: "inset(0% 0% 100% 0%)",
        duration: 0.75,
        ease: "expo.inOut",
        delay: 0.15,
        onComplete: () => {
          el.hidden = true;
          covering.current = false;
        },
      });
    }, 180);
    return () => clearTimeout(id);
  }, [pathname]);

  return (
    <div className="page-wipe" ref={panel} hidden aria-hidden="true">
      <span className="page-wipe__mask">
        <span className="page-wipe__label" ref={label} />
      </span>
    </div>
  );
}
