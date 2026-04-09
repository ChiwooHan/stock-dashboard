import type { StockData, Filters } from '@/types';

/**
 * All data providers must implement this interface.
 * Swap the active provider in src/lib/providers/index.ts.
 *
 * API keys go in .env.local:
 *   FINNHUB_API_KEY=...
 *   ALPHA_VANTAGE_KEY=...
 *   STOCKTWITS_TOKEN=...
 */
export interface StockProvider {
  readonly name: string;
  getRankings(filters?: Partial<Filters>): Promise<StockData[]>;
  getStockDetail(ticker: string): Promise<StockData | null>;
  searchStocks(query: string): Promise<Pick<StockData, 'ticker' | 'companyName' | 'sector'>[]>;
}
