'use client';

import { useEffect, useRef } from 'react';
import {
  createChart,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  LineStyle,
  type UTCTimestamp,
  type IChartApi,
} from 'lightweight-charts';
import type { CandlePoint } from '@/types';

interface Props {
  data:       CandlePoint[];
  openPrice?: number;     // reference line for day open
  height?:    number;     // px — defaults to parent's height via CSS
}

const COLORS = {
  up:         '#34d399',   // emerald-400
  down:       '#f87171',   // rose-400
  grid:       '#0f172a',   // slate-950
  crosshair:  'rgba(148,163,184,0.15)',  // slate-400 / 15%
  text:       '#475569',   // slate-600
  border:     '#1e293b',   // slate-800
  openLine:   'rgba(148,163,184,0.20)',
};

export function CandlestickChart({ data, openPrice, height = 200 }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef     = useRef<IChartApi | null>(null);
  const seriesRef    = useRef<ReturnType<IChartApi['addSeries']> | null>(null);

  // ── Create chart once ──────────────────────────────────────────────────────
  useEffect(() => {
    if (!containerRef.current) return;

    const chart = createChart(containerRef.current, {
      width:  containerRef.current.clientWidth,
      height: containerRef.current.clientHeight || height,
      layout: {
        background:  { type: ColorType.Solid, color: 'transparent' },
        textColor:   COLORS.text,
        fontFamily:  'ui-monospace, monospace',
        fontSize:    11,
      },
      grid: {
        vertLines: { color: COLORS.grid, style: LineStyle.Solid },
        horzLines: { color: COLORS.grid, style: LineStyle.Solid },
      },
      crosshair: {
        mode:     CrosshairMode.Normal,
        vertLine: { color: COLORS.crosshair, style: LineStyle.Dashed, labelBackgroundColor: '#1e293b' },
        horzLine: { color: COLORS.crosshair, style: LineStyle.Dashed, labelBackgroundColor: '#1e293b' },
      },
      rightPriceScale: {
        borderColor: COLORS.border,
        textColor:   COLORS.text,
      },
      timeScale: {
        borderColor:    COLORS.border,
        timeVisible:    true,
        secondsVisible: false,
        fixLeftEdge:    true,
        fixRightEdge:   true,
      },
      handleScroll: true,
      handleScale:  true,
    });

    const series = chart.addSeries(CandlestickSeries, {
      upColor:       COLORS.up,
      downColor:     COLORS.down,
      borderVisible: false,
      wickUpColor:   COLORS.up,
      wickDownColor: COLORS.down,
    });

    chartRef.current  = chart;
    seriesRef.current = series;

    // Resize observer — keeps chart sized to container
    const observer = new ResizeObserver(entries => {
      for (const entry of entries) {
        chart.applyOptions({
          width:  entry.contentRect.width,
          height: entry.contentRect.height,
        });
      }
    });
    observer.observe(containerRef.current);

    return () => {
      observer.disconnect();
      chart.remove();
      chartRef.current  = null;
      seriesRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Update data ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!seriesRef.current || !data.length) return;

    // lightweight-charts requires sorted, non-duplicate timestamps
    const sorted = [...data]
      .sort((a, b) => a.time - b.time)
      .map(d => ({
        time:  d.time as UTCTimestamp,
        open:  d.open,
        high:  d.high,
        low:   d.low,
        close: d.close,
      }));

    seriesRef.current.setData(sorted);
    chartRef.current?.timeScale().fitContent();
  }, [data]);

  // ── Day-open reference line ────────────────────────────────────────────────
  useEffect(() => {
    if (!chartRef.current || !seriesRef.current || !openPrice || !data.length) return;
    // Use price lines for the open reference
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (seriesRef.current as any).createPriceLine?.({
      price:       openPrice,
      color:       COLORS.openLine,
      lineWidth:   1,
      lineStyle:   LineStyle.Dashed,
      axisLabelVisible: false,
    });
  }, [openPrice, data]);

  return <div ref={containerRef} className="w-full h-full" />;
}
