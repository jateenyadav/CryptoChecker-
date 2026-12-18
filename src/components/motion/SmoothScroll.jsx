import { useEffect, useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";
import { ScrollTrigger, scrollToTop, startSmooth, stopSmooth } from "./smooth.js";

/** Starts Lenis once, and resets the scroll position (and every ScrollTrigger) when the route changes. */
export default function SmoothScroll() {
  const { pathname } = useLocation();

  useEffect(() => {
    startSmooth();
    return stopSmooth;
  }, []);

  useLayoutEffect(() => {
    scrollToTop();
    const id = setTimeout(() => ScrollTrigger.refresh(), 400);
    return () => clearTimeout(id);
  }, [pathname]);

  return null;
}
