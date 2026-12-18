import { useEffect, useRef, useState } from "react";
import { createChart, CandlestickSeries } from "lightweight-charts";
import { getOhlc } from "../api/coingecko.js";
import { formatPrice, formatPercent } from "../utils/format.js";
import { baseOptions, placeTooltip, useChartColors } from "./chartTheme.js";
import { Spinner, ErrorMessage } from "./Status.jsx";

/** Candlestick chart (TradingView lightweight-charts) with a hover tooltip showing open/high/low/close. */
export default function CandleChart({ id, currency, days, height = 340, compact = false, tone }) {
  const box = useRef(null);
  const tip = useRef(null);
  const chartRef = useRef(null);
  const seriesRef = useRef(null);
  const colors = useChartColors(tone);
  const [state, setState] = useState({ status: "loading", data: [] });
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, status: "loading" }));
    getOhlc(id, { currency, days })
      .then((rows) => {
        if (!alive) return;
        const seen = new Set();
        const data = rows
          .map(([t, open, high, low, close]) => ({ time: Math.floor(t / 1000), open, high, low, close }))
          .filter((d) => (seen.has(d.time) ? false : seen.add(d.time)))
          .sort((a, b) => a.time - b.time);
        setState({ status: "done", data });
      })
      .catch((err) => alive && setState({ status: "error", error: err.message, data: [] }));
    return () => { alive = false; };
  }, [id, currency, days, reload]);

  // Create the chart once.
  useEffect(() => {
    const chart = createChart(box.current, baseOptions(colors));
    const series = chart.addSeries(CandlestickSeries, { borderVisible: false });
    chartRef.current = chart;
    seriesRef.current = series;
    const onMove = (p) => {
      const el = tip.current;
      if (!el) return;
      const d = p.time && p.point ? p.seriesData.get(series) : null;
      if (!d || p.point.x < 0 || p.point.y < 0) { el.hidden = true; return; }
      const change = ((d.close - d.open) / d.open) * 100;
      el.hidden = false;
      el.innerHTML = `<strong>${new Date(d.time * 1000).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</strong>
        <span>Open</span><b>${formatPrice(d.open, el.dataset.cur)}</b><span>High</span><b>${formatPrice(d.high, el.dataset.cur)}</b>
        <span>Low</span><b>${formatPrice(d.low, el.dataset.cur)}</b><span>Close</span><b>${formatPrice(d.close, el.dataset.cur)}</b>
        <span>Change</span><b>${change >= 0 ? "▲" : "▼"} ${formatPercent(change)}</b>`;
      placeTooltip(el, box.current, p.point);
    };
    chart.subscribeCrosshairMove(onMove);
    return () => { chart.unsubscribeCrosshairMove(onMove); chart.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    chartRef.current?.applyOptions(baseOptions(colors));
    seriesRef.current?.applyOptions({ upColor: colors.up, downColor: colors.down, wickUpColor: colors.up, wickDownColor: colors.down });
  }, [colors]);

  useEffect(() => {
    if (state.status !== "done" || !seriesRef.current) return;
    seriesRef.current.setData(state.data);
    seriesRef.current.applyOptions({ priceFormat: { type: "custom", formatter: (v) => formatPrice(v, currency), minMove: 1e-8 } });
    chartRef.current.timeScale().fitContent();
  }, [state, currency]);

  return (
    <div className={"chart" + (compact ? " chart--compact" : "")} data-testid="candle-chart">
      <div className="chart__box" ref={box} style={{ height }} role="img" aria-label={`Candlestick price chart, last ${days} days`}>
        <div className="chart-tip" ref={tip} hidden data-cur={currency} />
      </div>
      {state.status === "loading" && <div className="chart__overlay"><Spinner label="Loading chart…" /></div>}
      {state.status === "error" && <div className="chart__overlay"><ErrorMessage message={state.error} onRetry={() => setReload((n) => n + 1)} /></div>}
    </div>
  );
}
