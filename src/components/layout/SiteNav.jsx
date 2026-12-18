import { useEffect, useRef, useState } from "react";
import { NavLink, Link, useLocation } from "react-router-dom";
import { useTheme } from "../../context/ThemeContext.jsx";
import { useCurrency } from "../../context/CurrencyContext.jsx";
import { useWatchlist } from "../../context/WatchlistContext.jsx";
import { usePortfolio } from "../../context/PortfolioContext.jsx";
import { useAlerts } from "../../context/AlertsContext.jsx";
import { SUPPORTED_CURRENCIES } from "../../api/coingecko.js";
import SearchPalette from "../SearchPalette.jsx";
import { AccountMenu } from "../Account.jsx";
import { switchThemeWithReveal } from "../motion/themeTransition.js";
import { lockScroll } from "../motion/smooth.js";
import { SunIcon, MoonIcon, SearchIcon } from "../Icons.jsx";

function useLinks() {
  const { count } = useWatchlist();
  const { count: portfolioCount } = usePortfolio();
  const { count: alertCount, triggeredCount } = useAlerts();
  return [
    { to: "/", label: "Market", end: true },
    { to: "/watchlist", label: "Watchlist", badge: count },
    { to: "/portfolio", label: "Portfolio", badge: portfolioCount },
    { to: "/converter", label: "Converter" },
    { to: "/compare", label: "Compare" },
    { to: "/heatmap", label: "Heatmap" },
    { to: "/alerts", label: "Alerts", badge: triggeredCount > 0 ? triggeredCount : alertCount, alert: triggeredCount > 0 },
  ];
}

function Badge({ n, alert }) {
  if (!n) return null;
  return <span className={"badge" + (alert ? " badge--alert" : "")}>{n}</span>;
}

function Mark() {
  return (
    <svg className="mark" width="26" height="26" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="currentColor" />
      <path d="M7 21.5l5.2-6 4.3 3.6L25 9.5" fill="none" stroke="var(--mark-ink)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="25" cy="9.5" r="2.4" fill="var(--mark-ink)" />
    </svg>
  );
}

/**
 * The floating navigation. Wide screens: one pill with every link and control. Narrow screens: the
 * brand, search and a Menu button that opens a full-screen sheet (Esc closes it, focus returns).
 * It turns light-on-ink while it sits over an ink band (html.nav-on-ink, set by the motion layer).
 */
export default function SiteNav() {
  const { theme, toggleTheme } = useTheme();
  const { currency, setCurrency } = useCurrency();
  const links = useLinks();
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuBtn = useRef(null);
  const sheet = useRef(null);
  const { pathname } = useLocation();

  // Global ⌘K / Ctrl+K shortcut to open the search palette.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Close the menu on navigation.
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    lockScroll(true);
    const first = sheet.current?.querySelector("a, button, select");
    first?.focus();
    const btn = menuBtn.current;
    const onKey = (e) => {
      if (e.key === "Escape") setMenuOpen(false);
      if (e.key === "Tab" && sheet.current) {
        const items = [...sheet.current.querySelectorAll("a, button, select")].filter((n) => !n.disabled);
        items.unshift(btn);
        const i = items.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); items[items.length - 1].focus(); }
        else if (!e.shiftKey && i === items.length - 1) { e.preventDefault(); items[0].focus(); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      lockScroll(false);
      btn?.focus({ preventScroll: true });
    };
  }, [menuOpen]);

  const themeLabel = `Switch to ${theme === "dark" ? "Paper (light)" : "Ink (dark)"} theme`;
  const currencySelect = (cls) => (
    <label className={"select-wrap " + cls}>
      <span className="sr-only">Currency</span>
      <select className="select" value={currency} onChange={(e) => setCurrency(e.target.value)}>
        {SUPPORTED_CURRENCIES.map((c) => (
          <option key={c} value={c}>
            {c.toUpperCase()}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <header className={"nav" + (menuOpen ? " nav--open" : "")}>
      <div className="nav__bar">
        <Link to="/" className="nav__brand" aria-label="CryptoChecker home" data-no-transition={pathname === "/" ? "" : undefined}>
          <Mark />
          <span className="nav__name">CryptoChecker</span>
        </Link>

        <nav className="nav__links" aria-label="Primary">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => "nav__link" + (isActive ? " is-active" : "")}>
              <span className="nav__link-text" data-text={l.label}>{l.label}</span>
              <Badge n={l.badge} alert={l.alert} />
            </NavLink>
          ))}
        </nav>

        <div className="nav__controls">
          <button className="nav__search" onClick={() => setSearchOpen(true)} aria-label="Search coins" title="Search coins (⌘K)">
            <SearchIcon />
            <span className="nav__search-text">Search</span>
            <kbd>⌘K</kbd>
          </button>
          {currencySelect("nav__wide")}
          <button className="nav__icon nav__wide" onClick={(e) => switchThemeWithReveal(e, toggleTheme)} aria-label={themeLabel} title={themeLabel}>
            {theme === "dark" ? <SunIcon /> : <MoonIcon />}
          </button>
          <span className="nav__wide nav__account">
            <AccountMenu />
          </span>
          <button
            ref={menuBtn}
            className="nav__menu-btn"
            aria-expanded={menuOpen}
            aria-controls="site-menu"
            onClick={() => setMenuOpen((v) => !v)}
          >
            <span className="nav__burger" aria-hidden="true">
              <i />
              <i />
            </span>
            <span className="nav__menu-label">{menuOpen ? "Close" : "Menu"}</span>
          </button>
        </div>
      </div>

      <div id="site-menu" className="sheet" ref={sheet} hidden={!menuOpen} role="dialog" aria-modal="true" aria-label="Menu">
        <nav className="sheet__links" aria-label="Primary">
          {links.map((l, i) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => "sheet__link" + (isActive ? " is-active" : "")} style={{ "--i": i }}>
              <span className="sheet__num" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
              {l.label}
              <Badge n={l.badge} alert={l.alert} />
            </NavLink>
          ))}
        </nav>
        <div className="sheet__foot">
          {currencySelect("")}
          <button className="btn btn--line" onClick={(e) => switchThemeWithReveal(e, toggleTheme)}>
            {theme === "dark" ? <SunIcon /> : <MoonIcon />} {theme === "dark" ? "Paper theme" : "Ink theme"}
          </button>
          <AccountMenu />
        </div>
      </div>

      <SearchPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
    </header>
  );
}
