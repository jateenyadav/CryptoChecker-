import { lazy, Suspense } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import SiteNav from "./components/layout/SiteNav.jsx";
import SiteFooter from "./components/layout/SiteFooter.jsx";
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import { Spinner } from "./components/Status.jsx";
import GuestSync from "./components/GuestSync.jsx";
import MotionLayer from "./components/motion/MotionLayer.jsx";
import SmoothScroll from "./components/motion/SmoothScroll.jsx";
import Preloader from "./components/motion/Preloader.jsx";
import PageTransition from "./components/motion/PageTransition.jsx";
import Cursor from "./components/motion/Cursor.jsx";

// Code-split routes so each page (and the charting library) loads on demand.
const Home = lazy(() => import("./pages/Home.jsx"));
const Watchlist = lazy(() => import("./pages/Watchlist.jsx"));
const Portfolio = lazy(() => import("./pages/Portfolio.jsx"));
const Converter = lazy(() => import("./pages/Converter.jsx"));
const Compare = lazy(() => import("./pages/Compare.jsx"));
const Alerts = lazy(() => import("./pages/Alerts.jsx"));
const Heatmap = lazy(() => import("./pages/Heatmap.jsx"));
const CoinDetail = lazy(() => import("./pages/CoinDetail.jsx"));
const NotFound = lazy(() => import("./pages/NotFound.jsx"));

export default function App() {
  const { pathname } = useLocation();
  // The market and coin pages are full-bleed stages; the tool pages keep a centred column.
  const stage = pathname === "/" || pathname.startsWith("/coin/");
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <GuestSync />
      <SmoothScroll />
      <MotionLayer />
      <Cursor />
      <Preloader />
      <PageTransition />
      <SiteNav />
      <main id="main" tabIndex={-1} className={stage ? "main main--stage" : "container main main--page"}>
        <ErrorBoundary>
          <Suspense fallback={<div className="route-wait"><Spinner label="Loading…" /></div>}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/watchlist" element={<Watchlist />} />
              <Route path="/portfolio" element={<Portfolio />} />
              <Route path="/converter" element={<Converter />} />
              <Route path="/compare" element={<Compare />} />
              <Route path="/alerts" element={<Alerts />} />
              <Route path="/heatmap" element={<Heatmap />} />
              <Route path="/coin/:id" element={<CoinDetail />} />
              <Route path="/404" element={<NotFound />} />
              <Route path="*" element={<Navigate to="/404" replace />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </main>
      <SiteFooter />
    </>
  );
}
