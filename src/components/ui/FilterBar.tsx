'use client';

import { useState } from 'react';
import { SlidersHorizontal, ChevronDown } from 'lucide-react';
import clsx from 'clsx';
import type { Filters, SortOption, AppMode } from '@/types';
import { KO } from '@/lib/i18n/ko';

// ── Sort options ──────────────────────────────────────────────────────────────
const SORT_OPTIONS: { value: SortOption; label: string; modes: AppMode[] }[] = [
  { value: 'trafficScore',   label: KO.sort.trafficScore,   modes: ['popular']              },
  { value: 'discoveryScore', label: KO.sort.discoveryScore, modes: ['discovery']            },
  { value: 'mentionSurge',   label: KO.sort.mentionSurge,   modes: ['popular', 'discovery'] },
  { value: 'volumeSpike',    label: KO.sort.volumeSpike,    modes: ['popular', 'discovery'] },
  { value: 'newsSurge',      label: KO.sort.newsSurge,      modes: ['popular', 'discovery'] },
  { value: 'priceMove',      label: KO.sort.priceMove,      modes: ['popular', 'discovery'] },
];

const CAP_OPTIONS = [
  { value: 'all',   label: KO.filter.cap.all   },
  { value: 'large', label: KO.filter.cap.large  },
  { value: 'mid',   label: KO.filter.cap.mid    },
  { value: 'small', label: KO.filter.cap.small  },
  { value: 'micro', label: KO.filter.cap.micro  },
];

const SENTIMENT_OPTIONS = [
  { value: 'all',     label: KO.filter.sentiment.all     },
  { value: 'bullish', label: KO.filter.sentiment.bullish },
  { value: 'bearish', label: KO.filter.sentiment.bearish },
  { value: 'neutral', label: KO.filter.sentiment.neutral },
];

const SECTORS = [
  'all', 'Technology', 'Communication Services', 'Consumer Discretionary',
  'Consumer Staples', 'Financials', 'Health Care', 'Energy',
  'Utilities', 'Industrials', 'Materials',
];

const selectCls =
  'w-full text-[11px] bg-surface-card border border-border rounded px-2 py-1.5 ' +
  'text-slate-400 focus:outline-none focus:border-violet-700 appearance-none ' +
  'transition-colors cursor-pointer hover:border-border-bright';

interface Props {
  filters:         Filters;
  onFiltersChange: (f: Filters) => void;
  sortBy:          SortOption;
  onSortChange:    (s: SortOption) => void;
  mode:            AppMode;
  onModeChange:    (m: AppMode) => void;
}

export function FilterBar({ filters, onFiltersChange, sortBy, onSortChange, mode, onModeChange }: Props) {
  const visibleSorts = SORT_OPTIONS.filter(o => o.modes.includes(mode));
  // On mobile, secondary filters (cap/sentiment/sector/excludeLarge) start collapsed
  const [expanded, setExpanded] = useState(false);

  const hasActiveFilters =
    filters.marketCapTier !== 'all' ||
    filters.sentiment !== 'all' ||
    filters.sector !== 'all' ||
    filters.excludeLargeCap;

  return (
    <div className="border-b border-border flex-shrink-0">
      {/* ── Always-visible section ──────────────────────────── */}
      <div className="px-3 pt-3 pb-3 space-y-3">

        {/* Mode toggle */}
        <div className="flex rounded-md overflow-hidden border border-border">
          {(['popular', 'discovery'] as AppMode[]).map(m => (
            <button
              key={m}
              onClick={() => onModeChange(m)}
              className={clsx(
                'flex-1 text-[11px] py-2 transition-all',
                mode === m
                  ? 'bg-violet-600 text-white font-semibold'
                  : 'text-slate-600 hover:text-slate-400 bg-surface-card hover:bg-surface-hover'
              )}
            >
              {KO.mode[m]}
            </button>
          ))}
        </div>

        {/* Sort tabs */}
        <div>
          <p className="text-[9px] uppercase tracking-widest text-slate-700 mb-1.5 font-semibold">
            {KO.sort.label}
          </p>
          <div className="grid grid-cols-2 gap-1">
            {visibleSorts.map(o => (
              <button
                key={o.value}
                onClick={() => onSortChange(o.value)}
                className={clsx(
                  'text-[10px] py-2 rounded transition-all truncate px-1',
                  sortBy === o.value
                    ? 'bg-violet-500/20 text-violet-400 border border-violet-700/60'
                    : 'text-slate-600 hover:text-slate-400 border border-transparent hover:border-border'
                )}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>

        {/* Mobile: collapse toggle */}
        <button
          onClick={() => setExpanded(o => !o)}
          className={clsx(
            'lg:hidden w-full flex items-center justify-between px-2.5 py-2 rounded border text-[11px] transition-all',
            hasActiveFilters
              ? 'border-violet-700/60 text-violet-400 bg-violet-500/10'
              : 'border-border text-slate-600 hover:border-border-bright hover:text-slate-400'
          )}
        >
          <span className="flex items-center gap-2">
            <SlidersHorizontal className="w-3 h-3" />
            {KO.misc.moreFilters}
            {hasActiveFilters && (
              <span className="bg-violet-500 text-white text-[9px] rounded-full px-1.5 py-0.5 leading-none">
                ON
              </span>
            )}
          </span>
          <ChevronDown className={clsx('w-3.5 h-3.5 transition-transform', expanded && 'rotate-180')} />
        </button>

      </div>

      {/* ── Secondary filters ────────────────────────────────── */}
      {/* On desktop: always visible. On mobile: toggled by button above. */}
      <div className={clsx(
        'px-3 pb-3 space-y-2',
        // Mobile: conditionally hidden
        expanded ? 'block' : 'hidden lg:block'
      )}>

        {/* Cap + Sentiment */}
        <div className="grid grid-cols-2 gap-1.5">
          <select
            value={filters.marketCapTier}
            onChange={e => onFiltersChange({ ...filters, marketCapTier: e.target.value as Filters['marketCapTier'] })}
            className={selectCls}
          >
            {CAP_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>

          <select
            value={filters.sentiment}
            onChange={e => onFiltersChange({ ...filters, sentiment: e.target.value as Filters['sentiment'] })}
            className={selectCls}
          >
            {SENTIMENT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>

        {/* Sector */}
        <select
          value={filters.sector}
          onChange={e => onFiltersChange({ ...filters, sector: e.target.value })}
          className={selectCls}
        >
          {SECTORS.map(s => (
            <option key={s} value={s}>{s === 'all' ? KO.filter.sector.all : s}</option>
          ))}
        </select>

        {/* Toggle row: Exclude large cap + Signals only */}
        <div className="grid grid-cols-2 gap-1.5">
          {[
            {
              active:  filters.excludeLargeCap,
              label:   KO.filter.excludeLargeCap,
              onClick: () => onFiltersChange({ ...filters, excludeLargeCap: !filters.excludeLargeCap }),
              color:   'amber',
            },
            {
              active:  filters.signalsOnly,
              label:   KO.filter.signalsOnly,
              onClick: () => onFiltersChange({ ...filters, signalsOnly: !filters.signalsOnly }),
              color:   'violet',
            },
          ].map(({ active, label, onClick, color }) => (
            <button
              key={label}
              onClick={onClick}
              className={clsx(
                'flex items-center justify-between px-2.5 py-2 rounded border text-[11px] transition-all',
                active && color === 'amber' ? 'bg-amber-500/15 border-amber-600/50 text-amber-400' :
                active && color === 'violet' ? 'bg-violet-500/15 border-violet-600/50 text-violet-400' :
                'bg-surface-card border-border text-slate-600 hover:border-border-bright hover:text-slate-400'
              )}
            >
              <span className="truncate">{label}</span>
              <span className={clsx(
                'ml-1.5 w-3.5 h-3.5 rounded-sm border flex items-center justify-center flex-shrink-0',
                active && color === 'amber'  ? 'bg-amber-500 border-amber-500'   :
                active && color === 'violet' ? 'bg-violet-500 border-violet-500' :
                'border-border-bright'
              )}>
                {active && (
                  <svg viewBox="0 0 10 10" className="w-2.5 h-2.5 text-white fill-current">
                    <path d="M1.5 5l2.5 2.5 4.5-4.5" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                )}
              </span>
            </button>
          ))}
        </div>

      </div>
    </div>
  );
}
