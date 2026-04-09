/**
 * Social Sentiment Integration
 * ─────────────────────────────────────────────────────────────────────────────
 * Phase 1 (current): socialMentionSurge = proxy from news count
 *
 * Phase 2 — Stocktwits (free, 200 req/hour, no key for public feeds):
 *   GET https://api.stocktwits.com/api/2/streams/symbol/{TICKER}.json
 *   Returns: messages[], symbol.watchlist_count
 *   Map: count messages in last 24h → socialMentions
 *        bullish/bearish sentiment flags → sentimentBull/Bear
 *
 * Phase 3 — Reddit WSB (free, no key needed):
 *   GET https://www.reddit.com/r/wallstreetbets/search.json?q={TICKER}&sort=new&limit=100
 *   Count posts/comments mentioning the ticker in last 24h
 *   Upvote ratio as sentiment proxy
 *
 * Phase 4 — Korean community platforms:
 *   Naver Finance: https://finance.naver.com/item/board.naver?code={KOSPI_CODE}
 *     → Korean-listed stocks only; requires 종목코드
 *   DCInside 주식갤러리: scraping (no official API)
 *   FMKorea 주식 게시판: scraping (no official API)
 *   Kakao Open Chat: no API, not feasible
 *
 * Integration Pattern:
 *   1. Create a class implementing SocialProvider
 *   2. Register in a new src/lib/social/index.ts aggregator
 *   3. Call from FinnhubProvider.fetchStockData() or a separate /api/social route
 *   4. Merge results into StockData.socialMentions and .socialMentionSurge
 */

import type { Sentiment, SocialPlatform } from '@/types';

export interface SocialMentionRaw {
  platform:   SocialPlatform;
  count24h:   number;
  count7dAvg: number;
  sentiment:  Sentiment;
  fetchedAt:  string;
}

export interface SocialProvider {
  readonly name: SocialPlatform;
  /** Fetch mention data for a batch of tickers. Returns a map ticker → data. */
  getMentions(tickers: string[]): Promise<Record<string, SocialMentionRaw>>;
}

/** Aggregate across providers: sum counts, weighted-average sentiment */
export function aggregateSocial(
  mentions: SocialMentionRaw[],
): { total: number; surgeVs7d: number; sentiment: Sentiment } {
  if (!mentions.length) return { total: 0, surgeVs7d: 0, sentiment: 'neutral' };
  const total   = mentions.reduce((s, m) => s + m.count24h, 0);
  const avg7d   = mentions.reduce((s, m) => s + m.count7dAvg, 0);
  const surgeVs7d = avg7d > 0 ? Math.round(((total - avg7d) / avg7d) * 100) : 0;
  const bullCount = mentions.filter(m => m.sentiment === 'bullish').length;
  const bearCount = mentions.filter(m => m.sentiment === 'bearish').length;
  const sentiment: Sentiment = bullCount > bearCount ? 'bullish'
                             : bearCount > bullCount ? 'bearish'
                             : 'neutral';
  return { total, surgeVs7d, sentiment };
}
