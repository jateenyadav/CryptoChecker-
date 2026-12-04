import { useSelector } from "react-redux";
import { selectTheme } from "../store/themeSlice.js";

/**
 * Chart colours. Categorical slots and the up/down pair come from a validated colour-blind-safe palette
 * (checked with the dataviz validator: CVD ΔE ≥ 9 between neighbours, light and dark steps chosen separately).
 * Up/down is never colour alone: the tooltip and table also show ▲/▼ and the sign.
 */
export const PALETTE = {
  light: { series: ["#2a78d6", "#eb6834", "#1baf7a", "#eda100"], up: "#1baf7a", down: "#eb6834", text: "#52606d", grid: "#e8edf3", surface: "#ffffff", cross: "#94a3b8" },
  dark: { series: ["#3987e5", "#d95926", "#199e70", "#c98500"], up: "#199e70", down: "#d95926", text: "#a7b1c2", grid: "#1f2a3c", surface: "#121a2b", cross: "#64748b" },
};

export function useChartColors() {
  const theme = useSelector(selectTheme);
  return PALETTE[theme === "dark" ? "dark" : "light"];
}

export function baseOptions(c) {
  return {
    autoSize: true,
    layout: { background: { color: "transparent" }, textColor: c.text, fontFamily: "Inter, system-ui, sans-serif", attributionLogo: true },
    grid: { vertLines: { visible: false }, horzLines: { color: c.grid } },
    rightPriceScale: { borderVisible: false },
    timeScale: { borderVisible: false, timeVisible: true, secondsVisible: false },
    crosshair: { vertLine: { color: c.cross, labelBackgroundColor: c.cross }, horzLine: { color: c.cross, labelBackgroundColor: c.cross } },
    handleScale: { mouseWheel: false },
  };
}

/** Keep a hover tooltip inside the chart box. */
export function placeTooltip(el, box, point) {
  const w = el.offsetWidth || 160;
  const h = el.offsetHeight || 80;
  let x = point.x + 14;
  if (x + w > box.clientWidth) x = point.x - w - 14;
  let y = point.y + 14;
  if (y + h > box.clientHeight) y = Math.max(0, point.y - h - 14);
  el.style.transform = `translate(${Math.max(0, x)}px, ${y}px)`;
}

/** Escape text before it goes into tooltip HTML. */
export const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
