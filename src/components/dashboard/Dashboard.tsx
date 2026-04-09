'use client';

import { useState, useCallback } from 'react';
import { ChevronLeft } from 'lucide-react';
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
  signalsOnly:     false,
};

export function Dashboard() {
  const [selectedTicker, setSelectedTicker] = useState('NVDA');
  const [filters,  setFilters]  = useState<Filters>(DEFAULT_FILTERS);
  const [sortBy,   setSortBy]   = useState<SortOption>('trafficScore');
  const [searchQuery, setSearch] = useState('');
  const [mode,     setMode]     = useState<AppMode>('popular');
  // Mobile: 'list' shows the ranking panel; 'detail' shows the stock detail panel
  const [mobileView, setMobileView] = useState<'list' | 'detail'>('list');

  const { rankings, isLoading: rankLoading }  = useRankings({ filters, sortBy, searchQuery, mode });
  const { stock,    isLoading: stockLoading } = useStock(selectedTicker);

  const handleSelect = useCallback((t: string) => {
    setSelectedTicker(t);
    setMobileView('detail');
  }, []);

  const handleModeChange = useCallback((m: AppMode) => {
    setMode(m);
    setSortBy(m === 'discovery' ? 'discoveryScore' : 'trafficScore');
  }, []);

  // ── Shared panel renders ─────────────────────────────────────────────────
  const filterBar = (
    <FilterBar
      filters={filters}
      onFiltersChange={setFilters}
      sortBy={sortBy}
      onSortChange={setSortBy}
      mode={mode}
      onModeChange={handleModeChange}
    />
  );

  const rankingList = (
    <RankingList
      rankings={rankings}
      selectedTicker={selectedTicker}
      onSelect={handleSelect}
      isLoading={rankLoading}
      mode={mode}
    />
  );

  const stockDetail = stockLoading ? (
    <div className="flex items-center justify-center py-20 lg:flex-1">
      <Spinner size="lg" />
    </div>
  ) : stock ? (
    <StockPanel stock={stock} />
  ) : (
    <div className="flex flex-col items-center justify-center gap-3 text-slate-700 py-20 lg:flex-1">
      <span className="text-5xl opacity-10">◈</span>
      <p className="text-sm">{KO.misc.selectStock}</p>
    </div>
  );

  const trafficDetail = stock
    ? <TrafficCard stock={stock} mode={mode} />
    : <div className="h-full flex items-center justify-center text-slate-800 text-sm">{KO.misc.noStock}</div>;

  return (
    <div className="h-dvh flex flex-col bg-surface-base text-slate-100 overflow-hidden">
      <Header searchQuery={searchQuery} onSearch={setSearch} />

      {/* ══ DESKTOP layout — three fixed columns ════════════════════════════ */}
      <div className="hidden lg:flex flex-1 overflow-hidden min-h-0">
        <aside className="w-[272px] flex-shrink-0 border-r border-border flex flex-col overflow-hidden bg-surface-panel">
          {filterBar}
          {rankingList}
        </aside>

        <main className="flex-1 flex flex-col overflow-hidden border-r border-border bg-surface-base min-w-0">
          {stockDetail}
        </main>

        <aside className="w-[308px] flex-shrink-0 overflow-hidden bg-surface-panel">
          {trafficDetail}
        </aside>
      </div>

      {/* ══ MOBILE layout — single column, view-switched ════════════════════ */}
      <div className="flex lg:hidden flex-1 flex-col overflow-hidden min-h-0">

        {/* ── List view ───────────────────────────────────────────────────── */}
        {mobileView === 'list' && (
          <div className="flex flex-col flex-1 overflow-hidden">
            {filterBar}
            {rankingList}
          </div>
        )}

        {/* ── Detail view ─────────────────────────────────────────────────── */}
        {mobileView === 'detail' && (
          <div className="flex flex-col flex-1 overflow-hidden">
            {/* Back navigation bar */}
            <div className="flex items-center gap-3 px-3 py-2.5 border-b border-border bg-surface-panel flex-shrink-0">
              <button
                onClick={() => setMobileView('list')}
                className="flex items-center gap-1 text-violet-400 active:opacity-50 transition-opacity py-1"
              >
                <ChevronLeft className="w-4 h-4" />
                <span className="text-[13px] font-medium">{KO.misc.backToList}</span>
              </button>
              <span className="text-[14px] font-mono font-bold text-slate-100 tracking-wider ml-1">
                {selectedTicker}
              </span>
            </div>

            {/* Scrollable detail: StockPanel + TrafficCard stacked */}
            <div className="flex-1 overflow-y-auto">
              {stockDetail}
              {stock && (
                <div className="border-t border-border">
                  {trafficDetail}
                </div>
              )}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
