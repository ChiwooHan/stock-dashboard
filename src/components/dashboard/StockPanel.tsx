'use client';

import clsx from 'clsx';
import { TrendingUp, TrendingDown, Clock } from 'lucide-react';
import type { StockData } from '@/types';
import { PriceChart } from './PriceChart';
import { Badge } from '../ui/Badge';
import {
  formatPrice, formatMarketCap, formatVolume,
  formatChangePct, formatRelVol, timeAgo,
} from '@/lib/utils/format';
import { KO } from '@/lib/i18n/ko';

interface Props { stock: StockData; }

function MetricCell({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-0.5">
      <span className="text-[9px] uppercase tracking-widest text-slate-700">{label}</span>
      <span className={clsx('text-[12px] font-mono tabular', highlight ? 'text-amber-400' : 'text-slate-300')}>
        {value}
      </span>
    </div>
  );
}

function Divider() {
  return <div className="w-px h-6 bg-border self-center" />;
}

export function StockPanel({ stock }: Props) {
  const up       = stock.priceChangePct >= 0;
  const openPrice = Math.round((stock.price / (1 + stock.priceChangePct / 100)) * 100) / 100;
  const isHighVol = stock.relVolume >= 2;

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* ── Header ─────────────────────────────────────────────── */}
      <div className="px-6 py-4 border-b border-border flex-shrink-0">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <h2 className="text-[22px] font-bold font-mono tracking-wider text-slate-50">
                {stock.ticker}
              </h2>
              <Badge variant="violet">{stock.exchange}</Badge>
              <Badge variant="default">{stock.sector}</Badge>
            </div>
            <p className="text-sm text-slate-500">{stock.companyName}</p>
          </div>

          <div className="text-right">
            <p className="text-[28px] font-bold font-mono tabular text-slate-50 leading-none">
              ${formatPrice(stock.price)}
            </p>
            <div className={clsx('flex items-center gap-2 justify-end mt-1.5 text-sm font-mono tabular font-semibold',
              up ? 'text-emerald-400' : 'text-rose-400'
            )}>
              {up
                ? <TrendingUp className="w-4 h-4" />
                : <TrendingDown className="w-4 h-4" />
              }
              {up ? '+' : ''}{formatPrice(stock.priceChange)} &nbsp;
              ({formatChangePct(stock.priceChangePct)})
            </div>
          </div>
        </div>
      </div>

      {/* ── Chart ─────────────────────────────────────────────── */}
      <div className="px-5 pt-4 pb-2 flex-shrink-0">
        <PriceChart data={stock.intradayData} openPrice={openPrice} height={188} />
      </div>

      {/* ── Metrics row ────────────────────────────────────────── */}
      <div className="flex items-center justify-around px-6 py-3 border-t border-b border-border flex-shrink-0 bg-surface-panel/50">
        <MetricCell label={KO.stats.marketCap}  value={formatMarketCap(stock.marketCap)} />
        <Divider />
        <MetricCell label={KO.stats.volume}     value={formatVolume(stock.volume)} />
        <Divider />
        <MetricCell label={KO.stats.avgVolume}  value={formatVolume(stock.avgVolume)} />
        <Divider />
        <MetricCell label={KO.stats.relVolume}  value={formatRelVol(stock.relVolume)} highlight={isHighVol} />
        <Divider />
        <MetricCell label={KO.stats.high52w}    value={`$${formatPrice(stock.high52w)}`} />
        <Divider />
        <MetricCell label={KO.stats.low52w}     value={`$${formatPrice(stock.low52w)}`} />
        {stock.pe && <><Divider /><MetricCell label={KO.stats.pe} value={stock.pe.toFixed(1)} /></>}
      </div>

      {/* ── News + About ────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5">
        <section>
          <h3 className="text-[9px] uppercase tracking-widest text-slate-700 mb-3 font-semibold">
            {KO.sections.recentNews}
          </h3>
          <div className="space-y-2">
            {stock.recentNews.map(item => (
              <div
                key={item.id}
                className="flex gap-3 p-3 rounded-lg bg-surface-card border border-border hover:border-border-bright transition-colors"
              >
                <span className={clsx(
                  'mt-1.5 flex-shrink-0 w-1.5 h-1.5 rounded-full',
                  item.sentiment === 'positive' ? 'bg-emerald-500' :
                  item.sentiment === 'negative' ? 'bg-rose-500' : 'bg-slate-600'
                )} />

                <div className="flex-1 min-w-0">
                  <p className="text-[13px] text-slate-200 leading-snug">{item.headline}</p>
                  <div className="flex items-center gap-1.5 mt-1.5 text-[11px] text-slate-600">
                    <span className="font-medium">{item.source}</span>
                    <span>·</span>
                    <Clock className="w-3 h-3" />
                    <span>{timeAgo(item.publishedAt)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h3 className="text-[9px] uppercase tracking-widest text-slate-700 mb-2 font-semibold">
            {KO.sections.about}
          </h3>
          <p className="text-[12px] text-slate-600 leading-relaxed">{stock.description}</p>
          <div className="flex flex-wrap gap-1.5 mt-3">
            <Badge variant="default">{stock.sector}</Badge>
            <Badge variant="default">{stock.industry}</Badge>
            {stock.shortFloat && stock.shortFloat > 8 && (
              <Badge variant="amber">Short: {stock.shortFloat}%</Badge>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
