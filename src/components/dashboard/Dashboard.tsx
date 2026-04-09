'use client';

import { useState, useCallback } from 'react';
import type { Filters, SortOption, AppMode } from '@/types';
import { Header }       from '../layout/Header';
import { FilterBar }    from '../ui/FilterBar';
import { RankingList }  from './RankingList';
import { StockPanel }   from './StockPanel';
import { TrafficCard }  from './TrafficCard';
import { Spinner }      from '../ui/Spinner';
import { useRankings }  from '@/hooks/useRankings';
import { useStock }     from '@/hooks/useStock';
import { KO }           from '@/lib/i18n/ko';

const DEFAULT_FILTERS: Filters = {
  marketCapTier:   'all',
  sector:          'all',
  sentiment:       'all',
  country:         'US',
  excludeLargeCap: false,
};

export function Dashboard() {
  const [selectedTicker, setSelectedTicker] = useState('NVDA');
  const [filters,  setFilters]  = useState<Filters>(DEFAULT_FILTERS);
  const [sortBy,   setSortBy]   = useState<SortOption>('trafficScore');
  const [searchQuery, setSearch] = useState('');
  const [mode,     setMode]     = useState<AppMode>('popular');

  const { rankings, isLoading: rankLoading }  = useRankings({ filters, sortBy, searchQuery, mode });
  const { stock,    isLoading: stockLoading } = useStock(selectedTicker);

  const handleSelect   = useCallback((t: string) => setSelectedTicker(t), []);
  const handleModeChange = useCallback((m: AppMode) => {
    setMode(m);
    setSortBy(m === 'discovery' ? 'discoveryScore' : 'trafficScore');
  }, []);

  return (
    <div className="h-screen flex flex-col bg-surface-base text-slate-100 overflow-hidden">
      <Header searchQuery={searchQuery} onSearch={setSearch} />

      <div className="flex-1 flex overflow-hidden min-h-0">

        {/* ── Left: Rankings ──────────────────────────────── */}
        <aside className="w-[272px] flex-shrink-0 border-r border-border flex flex-col overflow-hidden bg-surface-panel">
          <FilterBar
            filters={filters}
            onFiltersChange={setFilters}
            sortBy={sortBy}
            onSortChange={setSortBy}
            mode={mode}
            onModeChange={handleModeChange}
          />
          <RankingList
            rankings={rankings}
            selectedTicker={selectedTicker}
            onSelect={handleSelect}
            isLoading={rankLoading}
            mode={mode}
          />
        </aside>

        {/* ── Center: Stock detail ─────────────────────────── */}
        <main className="flex-1 flex flex-col overflow-hidden border-r border-border bg-surface-base min-w-0">
          {stockLoading ? (
            <div className="flex-1 flex items-center justify-center">
              <Spinner size="lg" />
            </div>
          ) : stock ? (
            <StockPanel stock={stock} />
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 text-slate-700">
              <span className="text-5xl opacity-10">◈</span>
              <p className="text-sm">{KO.misc.selectStock}</p>
            </div>
          )}
        </main>

        {/* ── Right: Traffic + Discovery card ──────────────── */}
        <aside className="w-[308px] flex-shrink-0 overflow-hidden bg-surface-panel">
          {stock
            ? <TrafficCard stock={stock} mode={mode} />
            : <div className="h-full flex items-center justify-center text-slate-800 text-sm">
                {KO.misc.noStock}
              </div>
          }
        </aside>

      </div>
    </div>
  );
}
