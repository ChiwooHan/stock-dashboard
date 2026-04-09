/**
 * Economic Events / Calendar Integration
 * ─────────────────────────────────────────────────────────────────────────────
 * When ready to implement:
 *
 * Option A — Finnhub /calendar/economic (free tier, US only, limited fields):
 *   GET https://finnhub.io/api/v1/calendar/economic?from=YYYY-MM-DD&to=YYYY-MM-DD
 *
 * Option B — Financial Modeling Prep /economic_calendar (free: 250 calls/day):
 *   GET https://financialmodelingprep.com/api/v3/economic_calendar
 *       ?from=YYYY-MM-DD&to=YYYY-MM-DD&apikey={KEY}
 *
 * Option C — Hardcoded upcoming FOMC/CPI/NFP dates (refresh manually quarterly)
 *
 * Integration Pattern:
 *   1. Add GET /api/events/calendar route → cache 1h (calendar rarely changes)
 *   2. Client fetches on mount, stores in React context or SWR cache
 *   3. TrafficCard shows upcoming high-impact events in "주요 이벤트" section
 *   4. RankingItem shows event badge (e.g. ⚡ FOMC) for stocks sensitive to the event
 *
 * Korean labels for common events:
 *   CPI → 소비자물가지수
 *   FOMC → FOMC 회의 / 기준금리 결정
 *   NFP → 비농업 고용
 *   GDP → 국내총생산
 *   PPI → 생산자물가지수
 *   Retail Sales → 소매판매
 */

import type { EconomicEvent } from '@/types';

/** High-impact events hardcoded as placeholder until a live feed is connected */
export const PLACEHOLDER_EVENTS: EconomicEvent[] = [
  {
    id:       'fomc-next',
    titleEn:  'FOMC Interest Rate Decision',
    titleKo:  'FOMC 기준금리 결정',
    date:     '',   // fill in from calendar API
    time:     '14:00 ET',
    impact:   'high',
    currency: 'USD',
  },
  {
    id:       'cpi-next',
    titleEn:  'CPI (YoY)',
    titleKo:  '소비자물가지수 (연간)',
    date:     '',
    time:     '08:30 ET',
    impact:   'high',
    currency: 'USD',
  },
  {
    id:       'nfp-next',
    titleEn:  'Non-Farm Payrolls',
    titleKo:  '비농업 고용지수',
    date:     '',
    time:     '08:30 ET',
    impact:   'high',
    currency: 'USD',
  },
];

export const IMPACT_COLOR: Record<EconomicEvent['impact'], string> = {
  high:   'text-rose-400   border-rose-800/60   bg-rose-950/40',
  medium: 'text-amber-400  border-amber-800/60  bg-amber-950/40',
  low:    'text-slate-500  border-slate-800/60  bg-slate-900/40',
};
