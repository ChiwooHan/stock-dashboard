'use client';

import { useState, useCallback } from 'react';
import clsx from 'clsx';
import { TrendingUp, TrendingDown, Clock, Languages, Loader2 } from 'lucide-react';
import type { StockData } from '@/types';
import { CandlestickChart } from './CandlestickChart';
import { Badge } from '../ui/Badge';
import {
  formatPrice, formatMarketCap, formatVolume,
  formatChangePct, formatRelVol, timeAgo,
} from '@/lib/utils/format';
import { KO } from '@/lib/i18n/ko';

interface Props { stock: StockData; }

function MetricCell({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-0.5 min-w-0">
      <span className="text-[9px] uppercase tracking-widest text-slate-700 text-center leading-tight">{label}</span>
      <span className={clsx('text-[12px] font-mono tabular', highlight ? 'text-amber-400' : 'text-slate-300')}>
        {value}
      </span>
    </div>
  );
}

// ── News item with on-demand Korean translation ──────────────────────────────
function NewsItemRow({
  id, headline, source, publishedAt, sentiment,
}: {
  id: string; headline: string; source: string;
  publishedAt: string; sentiment: string;
}) {
  const [translation, setTranslation] = useState<string | null>(null);
  const [loading,     setLoading]     = useState(false);
  const [showKo,      setShowKo]      = useState(false);

  const translate = useCallback(async () => {
    if (translation) { setShowKo(v => !v); return; }
    setLoading(true);
    try {
      const res = await fetch('/api/translate', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ text: headline }),
      });
      const { translation: t } = await res.json() as { translation?: string };
      setTranslation(t ?? '번역 실패');
      setShowKo(true);
    } catch {
      setTranslation('번역 실패');
      setShowKo(true);
    } finally {
      setLoading(false);
    }
  }, [headline, translation]);

  return (
    <div className="flex gap-3 p-3 rounded-lg bg-surface-card border border-border hover:border-border-bright transition-colors">
      <span className={clsx(
        'mt-1.5 flex-shrink-0 w-1.5 h-1.5 rounded-full',
        sentiment === 'positive' ? 'bg-emerald-500' :
        sentiment === 'negative' ? 'bg-rose-500'    : 'bg-slate-600'
      )} />

      <div className="flex-1 min-w-0">
        {/* Headline — toggles between English and Korean */}
        <p className="text-[13px] text-slate-200 leading-snug">
          {showKo && translation ? translation : headline}
        </p>

        <div className="flex items-center justify-between mt-1.5 gap-2">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-600 min-w-0">
            <span className="font-medium truncate max-w-[100px]">{source}</span>
            <span>·</span>
            <Clock className="w-3 h-3 flex-shrink-0" />
            <span>{timeAgo(publishedAt)}</span>
          </div>

          {/* Translation toggle button */}
          <button
            onClick={translate}
            disabled={loading}
            className={clsx(
              'flex items-center gap-1 text-[10px] px-2 py-0.5 rounded border flex-shrink-0 transition-all',
              showKo
                ? 'border-violet-700/60 text-violet-400 bg-violet-500/10'
                : 'border-border text-slate-700 hover:text-slate-500 hover:border-border-bright',
              loading && 'opacity-50 cursor-not-allowed'
            )}
          >
            {loading
              ? <Loader2 className="w-2.5 h-2.5 animate-spin" />
              : <Languages className="w-2.5 h-2.5" />
            }
            {showKo ? 'EN' : '한국어'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main panel ───────────────────────────────────────────────────────────────
export function StockPanel({ stock }: Props) {
  const up        = stock.priceChangePct >= 0;
  const openPrice = Math.round((stock.price / (1 + stock.priceChangePct / 100)) * 100) / 100;
  const isHighVol = (stock.relVolume ?? 0) >= 2;

  return (
    <div className="flex flex-col lg:h-full lg:overflow-hidden">

      {/* ── Header ─────────────────────────────────────────────── */}
      <div className="px-4 lg:px-6 py-4 border-b border-border flex-shrink-0">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 lg:gap-3 mb-1 flex-wrap">
              <h2 className="text-[20px] lg:text-[22px] font-bold font-mono tracking-wider text-slate-50">
                {stock.ticker}
              </h2>
              <Badge variant="violet">{stock.exchange}</Badge>
              <Badge variant="default" className="hidden sm:inline-flex">{stock.sector}</Badge>
            </div>
            <p className="text-[12px] lg:text-sm text-slate-500 truncate">{stock.companyName}</p>
          </div>

          <div className="text-right flex-shrink-0">
            <p className="text-[22px] lg:text-[28px] font-bold font-mono tabular text-slate-50 leading-none">
              ${formatPrice(stock.price)}
            </p>
            <div className={clsx(
              'flex items-center gap-1.5 lg:gap-2 justify-end mt-1.5 text-[12px] lg:text-sm font-mono tabular font-semibold',
              up ? 'text-emerald-400' : 'text-rose-400'
            )}>
              {up ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
              {up ? '+' : ''}{formatPrice(stock.priceChange)}&nbsp;
              ({formatChangePct(stock.priceChangePct)})
            </div>
          </div>
        </div>
      </div>

      {/* ── Candlestick chart ──────────────────────────────────── */}
      <div className="px-3 lg:px-5 pt-3 lg:pt-4 pb-2 flex-shrink-0">
        <div className="h-[150px] lg:h-[200px]">
          <CandlestickChart
            data={stock.candleData}
            openPrice={openPrice}
          />
        </div>
      </div>

      {/* ── Metrics ────────────────────────────────────────────── */}
      <div className="flex-shrink-0 border-t border-b border-border bg-surface-panel/50">
        <div className="grid grid-cols-3 lg:flex lg:items-center lg:justify-around px-4 lg:px-6 py-3 gap-y-3">
          <MetricCell label={KO.stats.marketCap}  value={formatMarketCap(stock.marketCap)} />
          <MetricCell label={KO.stats.volume}     value={formatVolume(stock.volume)} />
          <MetricCell label={KO.stats.relVolume}  value={formatRelVol(stock.relVolume)} highlight={isHighVol} />
          <MetricCell label={KO.stats.avgVolume}  value={formatVolume(stock.avgVolume)} />
          <MetricCell label={KO.stats.high52w}    value={`$${formatPrice(stock.high52w)}`} />
          <MetricCell label={KO.stats.low52w}     value={`$${formatPrice(stock.low52w)}`} />
          {stock.pe && <MetricCell label={KO.stats.pe} value={stock.pe.toFixed(1)} />}
        </div>
      </div>

      {/* ── News + About ────────────────────────────────────────── */}
      <div className="px-4 lg:px-6 py-4 space-y-5 lg:flex-1 lg:overflow-y-auto">

        <section>
          <h3 className="text-[9px] uppercase tracking-widest text-slate-700 mb-3 font-semibold flex items-center gap-2">
            {KO.sections.recentNews}
            <span className="text-[9px] text-slate-800 normal-case tracking-normal font-normal">
              · 한국어 보기 버튼으로 번역
            </span>
          </h3>
          <div className="space-y-2">
            {stock.recentNews.map(item => (
              <NewsItemRow
                key={item.id}
                id={item.id}
                headline={item.headline}
                source={item.source}
                publishedAt={item.publishedAt}
                sentiment={item.sentiment}
              />
            ))}
            {stock.recentNews.length === 0 && (
              <p className="text-[12px] text-slate-700 py-2">최근 뉴스 없음</p>
            )}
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
