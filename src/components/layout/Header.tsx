'use client';

import { Search, Zap } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { KO } from '@/lib/i18n/ko';

interface Props {
  searchQuery: string;
  onSearch:    (q: string) => void;
}

export function Header({ searchQuery, onSearch }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
      }
      if (e.key === 'Escape') inputRef.current?.blur();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  return (
    <header className="h-12 lg:h-14 flex items-center px-3 lg:px-5 border-b border-border bg-surface-panel flex-shrink-0 gap-3 lg:gap-4">

      {/* ── Logo ───────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-2 lg:gap-2.5 flex-shrink-0 lg:w-[272px]">
        <div className="w-6 h-6 lg:w-7 lg:h-7 rounded-md bg-gradient-to-br from-violet-600 to-violet-800 flex items-center justify-center shadow-lg shadow-violet-900/40">
          <Zap className="w-3.5 h-3.5 lg:w-4 lg:h-4 text-white fill-white" />
        </div>
        <div className="flex items-baseline gap-0 leading-none">
          <span className="text-[13px] lg:text-sm font-bold tracking-widest text-slate-100 uppercase">
            {KO.app.title}
          </span>
          {/* Subtitle hidden on mobile */}
          <span className="hidden lg:inline ml-2 text-[10px] text-slate-600 uppercase tracking-widest">
            {KO.app.subtitle}
          </span>
        </div>
      </div>

      {/* ── Search ─────────────────────────────────────────────────────── */}
      <div className="flex-1 min-w-0 lg:max-w-sm">
        <div className="relative group">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-600 group-focus-within:text-violet-500 transition-colors" />
          <input
            ref={inputRef}
            type="text"
            placeholder={KO.misc.search}
            value={searchQuery}
            onChange={e => onSearch(e.target.value)}
            className="w-full bg-surface-card border border-border rounded-lg pl-8 pr-3 lg:pr-14 py-1.5 lg:py-2 text-sm text-slate-300 placeholder:text-slate-700 focus:outline-none focus:border-violet-700 focus:bg-surface-hover transition-all"
          />
          {/* ⌘K hint — desktop only */}
          <kbd className="hidden lg:flex absolute right-3 top-1/2 -translate-y-1/2 text-[9px] text-slate-700 bg-surface-active border border-border px-1.5 py-0.5 rounded tracking-wider">
            ⌘K
          </kbd>
        </div>
      </div>

      {/* ── Spacer (desktop only) ───────────────────────────────────────── */}
      <div className="hidden lg:flex flex-1" />

      {/* ── Status indicators ──────────────────────────────────────────── */}
      <div className="flex items-center gap-3 lg:gap-5 flex-shrink-0">
        {/* Live dot — always visible */}
        <div className="flex items-center gap-1.5">
          <span className="relative flex h-1.5 w-1.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
            <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500" />
          </span>
          <span className="hidden sm:inline text-[11px] text-slate-600">{KO.app.live}</span>
        </div>

        {/* Market status + clock — desktop only */}
        <div className="hidden lg:flex items-center gap-1.5 text-[11px]">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          <span className="text-emerald-400 font-medium">{KO.app.marketOpen}</span>
        </div>
        <span className="hidden lg:inline text-[11px] text-slate-600 font-mono tabular">
          {new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false })}
        </span>
      </div>

    </header>
  );
}
