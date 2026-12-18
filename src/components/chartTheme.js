import { useSelector } from "react-redux";
import { selectTheme } from "../store/themeSlice.js";

/**
 * Chart colours. Categorical slots come from a validated colour-blind-safe palette (CVD dE >= 9 between
 * neighbours). Up/down follow the app's mint/coral pair, which differ in hue and lightness, and are never
 * colour alone: the tooltip and table also show the arrow and sign. Neutrals match the Paper / Ink themes.
 */
export const PALETTE = {
  light: { series: ["#1a4be0", "#d9622b", "#067a4f", "#a86a00"], up: "#067a4f", down: "#c8312b", text: "#5c5f66", grid: "#ececea", surface: "#ffffff", cross: "#8a8d93" },
  dark: { series: ["#5d86ff", "#ff8a4c", "#3be39b", "#e0a43a"], up: "#3be39b", down: "#ff6b5e", text: "#9097a3", grid: "#1a1d25", surface: "#0e1015", cross: "#5b6270" },
};

/** tone "ink" forces the dark palette, for charts sitting on an ink band in either theme. */
export function useChartColors(tone) {
  const theme = useSelector(selectTheme);
  return PALETTE[tone === "ink" || theme === "dark" ? "dark" : "light"];
}

export function baseOptions(c) {
  return {
    autoSize: true,
    layout: { background: { color: "transparent" }, textColor: c.text, fontFamily: "'Geist Mono Variable', ui-monospace, SFMono-Regular, Menlo, monospace", attributionLogo: true },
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
