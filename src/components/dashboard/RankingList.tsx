'use client';

import type { StockData, AppMode } from '@/types';
import { RankingItem } from './RankingItem';
import { Spinner } from '../ui/Spinner';
import { KO } from '@/lib/i18n/ko';

interface Props {
  rankings:       StockData[];
  selectedTicker: string;
  onSelect:       (t: string) => void;
  isLoading:      boolean;
  mode:           AppMode;
}

export function RankingList({ rankings, selectedTicker, onSelect, isLoading, mode }: Props) {
  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (rankings.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-center">
        <span className="text-3xl opacity-20">◎</span>
        <p className="text-xs text-slate-600">{KO.misc.noMatch}</p>
        <p className="text-[11px] text-slate-700">{KO.misc.adjustFilters}</p>
      </div>
    );
  }

  const isDiscovery = mode === 'discovery';
  const scoreHeader = isDiscovery ? KO.columns.discoveryScore : KO.columns.score;

  return (
    <div className="flex-1 overflow-y-auto">
      {/* Column headers */}
      <div className="flex items-center gap-1.5 px-3 py-1.5 border-b border-border-muted">
        <span className="text-[9px] text-slate-700 uppercase tracking-widest w-4 text-right">
          {KO.columns.rank}
        </span>
        <span className="text-[9px] text-slate-700 uppercase tracking-widest w-5 text-center">
          {KO.columns.change}
        </span>
        <span className="text-[9px] text-slate-700 uppercase tracking-widest flex-1">
          {KO.columns.ticker}
        </span>
        <span className="text-[9px] text-slate-700 uppercase tracking-widest">
          {scoreHeader}
        </span>
      </div>

      <div className="pb-2">
        {rankings.map(stock => (
          <RankingItem
            key={stock.ticker}
            stock={stock}
            isSelected={stock.ticker === selectedTicker}
            onClick={() => onSelect(stock.ticker)}
            mode={mode}
          />
        ))}
      </div>
    </div>
  );
}
