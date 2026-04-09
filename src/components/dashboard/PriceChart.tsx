'use client';

import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, ReferenceLine,
} from 'recharts';
import type { ChartPoint } from '@/types';
import { formatPrice } from '@/lib/utils/format';

interface Props {
  data:      ChartPoint[];
  openPrice: number;
  height?:   number | string;
}

function CustomTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  const price  = payload[0].value as number;
  const open   = payload[0].payload._open as number;
  const change = open > 0 ? ((price - open) / open) * 100 : 0;
  const up     = price >= open;
  return (
    <div className="bg-surface-card border border-border rounded-lg px-3 py-2 shadow-xl shadow-black/50">
      <p className="text-[10px] text-slate-600 mb-1 font-mono">{label}</p>
      <p className="text-sm font-mono font-semibold text-slate-100">${formatPrice(price)}</p>
      <p className={`text-[11px] font-mono mt-0.5 ${up ? 'text-emerald-400' : 'text-rose-400'}`}>
        {up ? '+' : ''}{change.toFixed(2)}% intraday
      </p>
    </div>
  );
}

export function PriceChart({ data, openPrice, height = 200 }: Props) {
  if (!data.length) return null;

  const last  = data[data.length - 1].price;
  const isUp  = last >= openPrice;
  const stroke  = isUp ? '#34d399' : '#f87171';
  const gradId  = isUp ? 'chart-up' : 'chart-down';
  const prices  = data.map(d => d.price);
  const minP    = Math.min(...prices);
  const maxP    = Math.max(...prices);
  const pad     = (maxP - minP) * 0.12 || 1;

  // Attach open price for tooltip calculation
  const chartData = data.map(d => ({ ...d, _open: openPrice }));

  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={chartData} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"   stopColor={stroke} stopOpacity={0.22} />
            <stop offset="100%" stopColor={stroke} stopOpacity={0}    />
          </linearGradient>
        </defs>

        <CartesianGrid
          vertical={false}
          strokeDasharray="0"
          stroke="rgba(255,255,255,0.04)"
        />

        {/* Open price reference line */}
        <ReferenceLine
          y={openPrice}
          stroke="rgba(255,255,255,0.12)"
          strokeDasharray="3 3"
        />

        <XAxis
          dataKey="time"
          tick={{ fill: '#334155', fontSize: 10, fontFamily: 'var(--font-mono)' }}
          axisLine={false}
          tickLine={false}
          interval="preserveStartEnd"
          padding={{ left: 8, right: 8 }}
        />
        <YAxis
          domain={[minP - pad, maxP + pad]}
          tick={{ fill: '#334155', fontSize: 10, fontFamily: 'var(--font-mono)' }}
          axisLine={false}
          tickLine={false}
          width={68}
          tickFormatter={v => `$${v >= 1000 ? (v / 1000).toFixed(1) + 'K' : v.toFixed(0)}`}
          orientation="right"
        />
        <Tooltip content={<CustomTooltip />} cursor={{ stroke: 'rgba(255,255,255,0.08)', strokeWidth: 1 }} />

        <Area
          type="monotone"
          dataKey="price"
          stroke={stroke}
          fill={`url(#${gradId})`}
          strokeWidth={1.5}
          dot={false}
          activeDot={{ r: 3, fill: stroke, stroke: 'none' }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
