import { useId, useRef } from "react";
import { useInView } from "./motion/useInView.js";

/**
 * Dependency-free sparkline (SVG). The line draws itself in the first time it scrolls into view and the
 * area under it fades up after. Colour follows the trend, and the label says "up" or "down" in words.
 */
export default function Sparkline({ data = [], width = 120, height = 40, strokeWidth = 1.75, label = "7 day price trend", className = "" }) {
  const gradientId = useId();
  const ref = useRef(null);
  const seen = useInView(ref);

  if (!data || data.length < 2) {
    return <svg ref={ref} width={width} height={height} aria-hidden="true" className={className} />;
  }

  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const pad = strokeWidth;
  const stepX = width / (data.length - 1);
  const points = data.map((value, i) => [i * stepX, pad + (1 - (value - min) / range) * (height - pad * 2)]);
  const linePath = points.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
  const areaPath = `${linePath} L${width},${height} L0,${height} Z`;
  const up = data[data.length - 1] >= data[0];
  const stroke = up ? "var(--up)" : "var(--down)";

  return (
    <svg
      ref={ref}
      className={("spark" + (seen ? " is-drawn" : "") + (className ? " " + className : "")).trim()}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={`${label}, ${up ? "up" : "down"}`}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.26" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path className="spark__area" d={areaPath} fill={`url(#${gradientId})`} />
      <path
        className="spark__line"
        d={linePath}
        pathLength="1"
        fill="none"
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}
