import { useEffect, useMemo, useRef } from "react";
import { createChart, LineSeries } from "lightweight-charts";
import { formatPercent } from "../utils/format.js";
import { baseOptions, esc, placeTooltip, useChartColors } from "./chartTheme.js";

/**
 * 7-day performance of 2-4 coins on one axis, indexed to 0 % at the start (so a $97k coin and a $0.30 coin
 * can share one scale). Legend with colour + name + last value, and a hover tooltip with every series.
 */
export default function CompareChart({ coins }) {
  const box = useRef(null);
  const tip = useRef(null);
  const chartRef = useRef(null);
  const seriesRef = useRef([]);
  const colors = useChartColors();

  const lines = useMemo(
    () =>
      coins.map((c) => {
        const prices = c.sparkline_in_7d?.price || [];
        const end = Math.floor(new Date(c.last_updated || Date.now()).getTime() / 3600000) * 3600; // hourly points
        const first = prices[0];
        return {
          id: c.id,
          name: c.name,
          symbol: c.symbol?.toUpperCase(),
          data: prices.map((p, i) => ({ time: end - (prices.length - 1 - i) * 3600, value: first ? ((p - first) / first) * 100 : 0 })),
        };
      }),
    [coins]
  );

  useEffect(() => {
    const chart = createChart(box.current, { ...baseOptions(colors), localization: { priceFormatter: (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}%` } });
    chartRef.current = chart;
    const onMove = (p) => {
      const el = tip.current;
      if (!el) return;
      if (!p.time || !p.point || p.point.x < 0) { el.hidden = true; return; }
      const rows = seriesRef.current
        .map(({ series, line, color }) => ({ v: p.seriesData.get(series)?.value, line, color }))
        .filter((r) => r.v !== undefined)
        .sort((a, b) => b.v - a.v);
      if (!rows.length) { el.hidden = true; return; }
      el.hidden = false;
      el.innerHTML = `<strong>${new Date(p.time * 1000).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit" })}</strong>` +
        rows.map((r) => `<span><i style="background:${r.color}"></i>${esc(r.line.symbol)}</span><b>${r.v >= 0 ? "▲" : "▼"} ${formatPercent(r.v)}</b>`).join("");
      placeTooltip(el, box.current, p.point);
    };
    chart.subscribeCrosshairMove(onMove);
    return () => { chart.unsubscribeCrosshairMove(onMove); chart.remove(); seriesRef.current = []; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    chart.applyOptions(baseOptions(colors));
    for (const s of seriesRef.current) chart.removeSeries(s.series);
    // Colour follows the coin's position in the user's list (fixed order, never cycled; max 4).
    seriesRef.current = lines.map((line, i) => {
      const color = colors.series[i % colors.series.length];
      const series = chart.addSeries(LineSeries, { color, lineWidth: 2, priceLineVisible: false, lastValueVisible: true, crosshairMarkerRadius: 4 });
      series.setData(line.data);
      return { series, line, color };
    });
    chart.timeScale().fitContent();
  }, [lines, colors]);

  return (
    <section className="chart compare-chart" aria-labelledby="compare-chart-title">
      <div className="compare-chart__head">
        <h2 id="compare-chart-title" className="compare-chart__title">7-day performance</h2>
        <ul className="legend" aria-label="Legend">
          {lines.map((l, i) => {
            const last = l.data[l.data.length - 1]?.value ?? 0;
            return (
              <li key={l.id} className="legend__item">
                <i className="legend__swatch" style={{ background: colors.series[i % colors.series.length] }} aria-hidden="true" />
                {l.name} <span className="legend__value">{last >= 0 ? "▲" : "▼"} {formatPercent(last)}</span>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="chart__box" ref={box} style={{ height: 300 }} role="img" aria-label="7-day performance of the selected coins, in percent from the start">
        <div className="chart-tip" ref={tip} hidden />
      </div>
    </section>
  );
}
