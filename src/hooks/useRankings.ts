'use client';

import { useState, useEffect, useCallback } from 'react';
import type { StockData, Filters, SortOption, AppMode } from '@/types';

interface Options {
  filters:      Filters;
  sortBy:       SortOption;
  searchQuery:  string;
  mode:         AppMode;
  refreshMs?:   number;
}

export function useRankings({ filters, sortBy, searchQuery, mode, refreshMs = 30_000 }: Options) {
  const [rankings,  setRankings]  = useState<StockData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error,     setError]     = useState<string | null>(null);

  const buildUrl = useCallback(() => {
    const p = new URLSearchParams({
      sort:         sortBy,
      q:            searchQuery,
      sector:       filters.sector,
      cap:          filters.marketCapTier,
      sentiment:    filters.sentiment,
      mode,
      excludeLarge:  filters.excludeLargeCap ? 'true' : 'false',
      signalsOnly:   filters.signalsOnly     ? 'true' : 'false',
    });
    return `/api/rankings?${p}`;
  }, [filters, sortBy, searchQuery, mode]);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    fetch(buildUrl())
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then(d  => { if (!cancelled) { setRankings(d.stocks); setError(null); } })
      .catch(e => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setIsLoading(false); });
    return () => { cancelled = true; };
  }, [buildUrl]);

  // Background refresh
  useEffect(() => {
    const id = setInterval(() =>
      fetch(buildUrl())
        .then(r => r.json())
        .then(d => setRankings(d.stocks))
        .catch(console.error),
      refreshMs
    );
    return () => clearInterval(id);
  }, [buildUrl, refreshMs]);

  return { rankings, isLoading, error };
}
