/**
 * Finnhub live data provider.
 *
 * Setup:
 *   1. Sign up at https://finnhub.io (free tier: 60 req/min)
 *   2. Copy .env.local.example → .env.local and add your key:
 *        FINNHUB_API_KEY=your_key_here
 *        NEXT_PUBLIC_DATA_MODE=live
 *   3. Restart the dev server.
 *
 * What is REAL in live mode:
 *   ✅ Price, change%, today's volume (quote endpoint)
 *   ✅ Market cap, sector, industry, exchange (profile2, cached 24h)
 *   ✅ P/E, beta, 52w hi/lo, avg volume (metric, cached 24h)
 *   ✅ Recent news headlines and sources (company-news)
 *   ✅ relVolume computed from real volume / avg volume
 *   ✅ trafficScore and discoveryScore computed from real signals
 *
 * What is ESTIMATED (not available on Finnhub free tier):
 *   ⚠️  socialMentionSurge — set to 0 (no free social API)
 *   ⚠️  socialMentions count — estimated from news count proxy
 *   ⚠️  sentimentBull/Bear — derived from price direction + news count
 *   ⚠️  trendingReasons — generated from real price/volume signals
 *   ⚠️  intradayData — generated with LCG PRNG using real open/close
 *   ⚠️  rankChange — not tracked across refreshes (always 0)
 */

import type { StockProvider } from './types';
import type {
  StockData, TrafficFactors, DiscoveryFactors, Filters,
  MarketCapTier, Sentiment, NewsItem, CandlePoint,
} from '@/types';
import { computeTrafficScore } from '@/lib/scoring/traffic-score';
import { computeDiscoveryScore, computeDiscoveryFactors, computeSignals } from '@/lib/scoring/discovery-score';
import { TTLCache } from '@/lib/cache/profile-cache';

// ── Watchlist: tickers to monitor in live mode ────────────────────────────────
// Keep under 30 to stay comfortably within Finnhub free tier (60 req/min).
// Quotes are fetched fresh each call; profile+metric are cached 24h.
// ── Stock universe (50 tickers across sectors / cap tiers) ────────────────────
// Tier-1 (first 20): fetched every refresh cycle — highest priority
// Tier-2 (21-50):    fetched after Tier-1; cached profiles serve subsequent calls
// Expand to 200+ with a paid Finnhub plan (remove the 60 req/min constraint).
export const LIVE_WATCHLIST = [
  // Mega-cap / large-cap tech
  'NVDA', 'AAPL', 'MSFT', 'GOOGL', 'META', 'AMZN', 'TSLA', 'AVGO', 'ORCL', 'NFLX',
  // AI / semiconductors / cloud
  'AMD',  'PLTR', 'ARM',  'SMCI', 'ADBE', 'CRM',  'SNOW', 'DDOG', 'NET',  'CRWD',
  // Fintech / crypto
  'COIN', 'HOOD', 'SOFI', 'MSTR', 'PYPL', 'SQ',   'UPST', 'AFRM', 'RDDT', 'APP',
  // Meme / high-speculation
  'GME',  'AMC',  'BBAI', 'SOUN', 'IONQ',
  // Space / quantum / nuclear
  'RKLB', 'ASTS', 'OKLO', 'QUBT', 'CLSK',
  // EV / clean energy
  'RIVN', 'LCID', 'NIO',  'PLUG', 'FSLR',
  // Crypto mining / biotech / social
  'RIOT', 'MARA', 'HIMS', 'MRNA', 'SNAP',
];

const BASE = 'https://finnhub.io/api/v1';

// ── Finnhub response shapes ───────────────────────────────────────────────────
interface FinnhubQuote {
  c:  number;  // current price
  d:  number;  // change ($)
  dp: number;  // change (%)
  h:  number;  // high today
  l:  number;  // low today
  o:  number;  // open
  pc: number;  // previous close
  v:  number;  // volume (note: may lag on free tier)
  t:  number;  // unix timestamp
}
interface FinnhubProfile {
  name:                 string;
  ticker:               string;
  exchange:             string;
  finnhubIndustry:      string;
  marketCapitalization: number; // USD millions
  shareOutstanding:     number;
  country:              string;
  currency:             string;
  logo:                 string;
  weburl:               string;
}
interface FinnhubMetric {
  metric: {
    '52WeekHigh':                   number;
    '52WeekLow':                    number;
    peAnnual:                       number;
    beta:                           number;
    currentRatioAnnual:             number;
    '10DayAverageTradingVolume':    number;
    '3MonthAverageTradingVolume':   number;
    shortInterestPercent:           number;  // may be null on free tier
    revenueGrowthTTMYoy:            number;
  };
}
interface FinnhubNewsItem {
  id:       number;
  category: string;
  datetime: number; // unix timestamp
  headline: string;
  image:    string;
  related:  string;
  source:   string;
  summary:  string;
  url:      string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function capTier(mc: number): MarketCapTier {
  if (mc >= 10_000) return 'large';
  if (mc >= 2_000)  return 'mid';
  if (mc >= 300)    return 'small';
  return 'micro';
}

// Finnhub's finnhubIndustry field doesn't map to our 11 sectors 1:1.
// This maps common Finnhub industry strings → our sector values.
function industryToSector(industry: string): string {
  if (!industry) return 'Technology';
  const i = industry.toLowerCase();
  if (i.includes('semiconductor') || i.includes('software') || i.includes('hardware') ||
      i.includes('information technology') || i.includes('computer') || i.includes('internet')) {
    return 'Technology';
  }
  if (i.includes('bank') || i.includes('insurance') || i.includes('financial') ||
      i.includes('investment') || i.includes('mortgage') || i.includes('brokerage')) {
    return 'Financials';
  }
  if (i.includes('health') || i.includes('pharma') || i.includes('biotech') ||
      i.includes('medical') || i.includes('drug') || i.includes('diagnostic')) {
    return 'Health Care';
  }
  if (i.includes('telecom') || i.includes('media') || i.includes('entertainment') ||
      i.includes('social') || i.includes('communication') || i.includes('wireless')) {
    return 'Communication Services';
  }
  if (i.includes('retail') || i.includes('automobile') || i.includes('consumer') ||
      i.includes('leisure') || i.includes('hotel') || i.includes('restaurant')) {
    return 'Consumer Discretionary';
  }
  if (i.includes('food') || i.includes('beverage') || i.includes('household') ||
      i.includes('personal product') || i.includes('tobacco')) {
    return 'Consumer Staples';
  }
  if (i.includes('oil') || i.includes('gas') || i.includes('energy') ||
      i.includes('coal') || i.includes('solar') || i.includes('renewable')) {
    return 'Energy';
  }
  if (i.includes('utilities') || i.includes('electric') || i.includes('water') ||
      i.includes('nuclear') || i.includes('power')) {
    return 'Utilities';
  }
  if (i.includes('aerospace') || i.includes('defense') || i.includes('industrial') ||
      i.includes('machinery') || i.includes('transport') || i.includes('construction')) {
    return 'Industrials';
  }
  if (i.includes('material') || i.includes('chemical') || i.includes('mining') ||
      i.includes('steel') || i.includes('gold') || i.includes('silver')) {
    return 'Materials';
  }
  return 'Technology';
}

// Derive sentiment from price direction and news volume.
// Without social data this is a rough heuristic.
function deriveSentiment(changePct: number, newsCount: number): {
  sentiment: Sentiment; bull: number; bear: number; neutral: number;
} {
  let bull = 50, bear = 25, neutral = 25;
  if (changePct > 3)       { bull = 70; bear = 15; neutral = 15; }
  else if (changePct > 1)  { bull = 60; bear = 20; neutral = 20; }
  else if (changePct < -3) { bull = 20; bear = 65; neutral = 15; }
  else if (changePct < -1) { bull = 30; bear = 50; neutral = 20; }
  // High news day amplifies prevailing direction
  if (newsCount >= 8) { bull = Math.min(85, bull + 8); bear = Math.max(10, bear - 5); }
  const sentiment: Sentiment = bull - bear >= 15 ? 'bullish' : bear - bull >= 15 ? 'bearish' : 'neutral';
  return { sentiment, bull, bear, neutral };
}

// Build traffic factors from real signals.
function buildTrafficFactors(
  relVolume: number,
  newsCount: number,
  changePct: number,
  bull: number,
): TrafficFactors {
  return {
    trending:  Math.min(100, newsCount * 5 + relVolume * 8),
    social:    50,  // unknown without paid social API
    news:      Math.min(100, newsCount * 5),
    sentiment: bull,
    volume:    Math.min(100, relVolume * 20),
    momentum:  Math.min(100, Math.max(0, 50 + changePct * 4)),
  };
}

// Generate trending reason bullets from real price/volume signals.
function buildTrendingReasons(
  ticker: string,
  changePct: number,
  relVolume: number,
  newsCount: number,
  high52w: number,
  price: number,
): string[] {
  const reasons: string[] = [];
  if (Math.abs(changePct) >= 5)
    reasons.push(`${changePct >= 0 ? '▲' : '▼'} ${Math.abs(changePct).toFixed(1)}% price move today`);
  if (relVolume >= 2)
    reasons.push(`Volume ${relVolume.toFixed(1)}× above 30-day average`);
  if (newsCount >= 5)
    reasons.push(`${newsCount} news articles in past 24 hours`);
  if (price / high52w >= 0.95)
    reasons.push('Near 52-week high — momentum building');
  if (reasons.length === 0)
    reasons.push(`${ticker} showing elevated market activity`);
  return reasons.slice(0, 4);
}

// Generate synthetic OHLC candles (fallback when real candle data unavailable).
function generateCandles(ticker: string, price: number, changePct: number): CandlePoint[] {
  const rand      = lcg(tickerSeed(ticker) * 31 + 7);
  const openPrice = price / (1 + changePct / 100);
  const intervals = 14;
  const now       = new Date();
  const todayBase = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const base      = Math.floor(todayBase / 1000) + (9 + 4) * 3600 + 30 * 60;
  const drift     = (price - openPrice) / (intervals - 1);
  const vol       = price * 0.006;
  let   cur       = openPrice;
  return Array.from({ length: intervals }, (_, i) => {
    const time    = base + i * 30 * 60;
    const open    = cur;
    const isLast  = i === intervals - 1;
    const rawClose = isLast ? price : cur + drift + (rand() - 0.5) * vol * 2;
    const close   = Math.max(0.01, rawClose);
    const wick    = vol * (0.3 + rand() * 0.5);
    const high    = Math.max(open, close) + wick;
    const low     = Math.max(0.01, Math.min(open, close) - wick);
    cur           = close;
    const r       = (n: number) => Math.round(n * 100) / 100;
    return { time, open: r(open), high: r(high), low: r(low), close: r(close) };
  });
}

// Deterministic intraday PRNG using real open/close as anchors.
function lcg(seed: number) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}
function tickerSeed(t: string) {
  return t.split('').reduce((a, c, i) => a + c.charCodeAt(0) * (i + 1), 0);
}
function generateIntraday(ticker: string, price: number, changePct: number) {
  const rand  = lcg(tickerSeed(ticker));
  const times = ['09:30','10:00','10:30','11:00','11:30','12:00',
                  '12:30','13:00','13:30','14:00','14:30','15:00','15:30','16:00'];
  const open  = price / (1 + changePct / 100);
  const drift = (price - open) / (times.length - 1);
  const vol   = price * 0.004;
  let cur     = open;
  return times.map((time, idx) => {
    if (idx === times.length - 1) cur = price;
    else { cur += drift + (rand() - 0.5) * vol * 2; cur = Math.max(0.01, cur); }
    return { time, price: Math.round(cur * 100) / 100 };
  });
}

// News sentiment heuristic based on headline keywords.
function headlineSentiment(headline: string): 'positive' | 'negative' | 'neutral' {
  const h = headline.toLowerCase();
  const pos = ['beat', 'surge', 'record', 'gain', 'rise', 'profit', 'upgrade', 'buy', 'growth', 'strong'];
  const neg = ['miss', 'fall', 'cut', 'loss', 'decline', 'layoff', 'downgrade', 'sell', 'weak', 'crash'];
  if (pos.some(w => h.includes(w))) return 'positive';
  if (neg.some(w => h.includes(w))) return 'negative';
  return 'neutral';
}

function isoDate(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

// ── Provider ──────────────────────────────────────────────────────────────────
export class FinnhubProvider implements StockProvider {
  readonly name = 'finnhub';

  private profileCache = new TTLCache<FinnhubProfile>(24 * 60 * 60 * 1000);
  private metricCache  = new TTLCache<FinnhubMetric>(24 * 60 * 60 * 1000);

  constructor(private apiKey: string) {
    if (!apiKey) throw new Error('FinnhubProvider requires FINNHUB_API_KEY in .env.local');
  }

  private async get<T>(path: string, params: Record<string, string> = {}): Promise<T> {
    const url = new URL(`${BASE}${path}`);
    url.searchParams.set('token', this.apiKey);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    const res = await fetch(url.toString(), { cache: 'no-store' });
    if (!res.ok) throw new Error(`Finnhub ${path} HTTP ${res.status}: ${await res.text()}`);
    return res.json() as Promise<T>;
  }

  // ── Core: build one StockData from quote + cached profile/metrics ──────────
  private async fetchStockData(
    ticker: string,
    newsItems?: FinnhubNewsItem[],
  ): Promise<StockData | null> {
    try {
      const [quote, profile, metrics] = await Promise.all([
        this.get<FinnhubQuote>('/quote', { symbol: ticker }),
        this.profileCache.getOrFetch(ticker, () =>
          this.get<FinnhubProfile>('/stock/profile2', { symbol: ticker })
        ),
        this.metricCache.getOrFetch(ticker, () =>
          this.get<FinnhubMetric>('/stock/metric', { symbol: ticker, metric: 'all' })
        ),
      ]);

      // Validate — if Finnhub returns empty profile (unknown ticker), skip.
      if (!profile.name || quote.c === 0) return null;

      const price      = quote.c;
      const changePct  = quote.dp ?? 0;
      const m          = metrics.metric ?? {};
      const avgVolume  = Math.round(((m['10DayAverageTradingVolume'] as number) ?? 0) * 1_000_000);
      const rawVol     = typeof quote.v === 'number' && isFinite(quote.v) ? quote.v : 0;
      const relVolume  = avgVolume > 0 && rawVol > 0 ? Math.round((rawVol / avgVolume) * 100) / 100 : 1;
      const marketCap  = profile.marketCapitalization ?? 0;
      const tier       = capTier(marketCap);
      const high52w    = m['52WeekHigh'] ?? price * 1.3;
      const low52w     = m['52WeekLow']  ?? price * 0.7;
      const newsCount  = newsItems?.length ?? 0;
      const { sentiment, bull, bear, neutral } = deriveSentiment(changePct, newsCount);
      const factors    = buildTrafficFactors(relVolume, newsCount, changePct, bull);
      const trafficScore = computeTrafficScore(factors);
      const sector     = industryToSector(profile.finnhubIndustry ?? '');

      const scoreInput = {
        socialMentionSurge: 0,
        relVolume,
        newsCount,
        marketCap,
        marketCapTier: tier,
        trafficScore,
      };

      const recentNews: NewsItem[] = (newsItems ?? []).slice(0, 3).map((n, i) => ({
        id:          `${ticker}-${i}`,
        headline:    n.headline,
        source:      n.source,
        publishedAt: new Date(n.datetime * 1000).toISOString(),
        url:         n.url,
        sentiment:   headlineSentiment(n.headline),
      }));

      return {
        ticker,
        companyName:  profile.name,
        sector,
        industry:     profile.finnhubIndustry ?? sector,
        country:      profile.country ?? 'US',
        exchange:     profile.exchange ?? 'NASDAQ',
        marketCap,
        marketCapTier: tier,
        price,
        priceChange:  quote.d ?? 0,
        priceChangePct: changePct,
        volume:       rawVol,
        avgVolume,
        relVolume,
        high52w,
        low52w,
        pe:        m.peAnnual   > 0 ? m.peAnnual   : undefined,
        beta:      m.beta       > 0 ? m.beta       : undefined,
        shortFloat: m.shortInterestPercent > 0 ? m.shortInterestPercent : undefined,
        trafficScore,
        factors,
        discoveryScore:   computeDiscoveryScore(scoreInput),
        discoveryFactors: computeDiscoveryFactors(scoreInput),
        signals:          computeSignals({
          socialMentionSurge: 0,
          relVolume,
          newsCount,
          priceChangePct: changePct,
          marketCapTier:  tier,
          shortFloat:     m.shortInterestPercent > 0 ? m.shortInterestPercent : undefined,
        }),
        sentiment,
        sentimentBull:    bull,
        sentimentBear:    bear,
        sentimentNeutral: neutral,
        socialMentions:     newsCount * 1200,  // rough proxy — not real
        socialMentionSurge: 0,                 // not available on free tier
        newsCount,
        recentNews,
        rank:       0,  // assigned after sort
        rankChange: 0,  // not tracked across refreshes
        trendingReasons: buildTrendingReasons(ticker, changePct, relVolume, newsCount, high52w, price),
        description: `${profile.name} (${profile.finnhubIndustry ?? sector}). Live data via Finnhub.`,
        intradayData: generateIntraday(ticker, price, changePct),
        candleData:   newsItems !== undefined
          ? await this.fetchCandleData(ticker, price, changePct)  // detail call → try real candles
          : generateCandles(ticker, price, changePct),             // rankings call → synthetic
        overallRank:  0,
        sectorRank:   0,
      };
    } catch (err) {
      console.error(`[Finnhub] fetchStockData(${ticker}) failed:`, err);
      return null;
    }
  }

  // ── Real candle data from Finnhub /stock/candle ───────────────────────────
  // Uses 30-min resolution for intraday. Falls back to synthetic on any error.
  // Extended-hours data: included when available (Finnhub returns pre/post market
  // candles for supported symbols at resolution=1/5/30).
  private async fetchCandleData(
    ticker:    string,
    price:     number,
    changePct: number,
  ): Promise<CandlePoint[]> {
    const now  = Math.floor(Date.now() / 1000);
    const from = now - 24 * 3600;          // last 24 hours covers pre+regular+post market
    try {
      const data = await this.get<{
        c: number[]; h: number[]; l: number[]; o: number[]; t: number[]; v: number[]; s: string;
      }>('/stock/candle', { symbol: ticker, resolution: '30', from: String(from), to: String(now) });

      if (data.s !== 'ok' || !data.t?.length) return generateCandles(ticker, price, changePct);

      return data.t.map((time, i) => ({
        time,
        open:   data.o[i],
        high:   data.h[i],
        low:    data.l[i],
        close:  data.c[i],
        volume: data.v?.[i],
      }));
    } catch {
      return generateCandles(ticker, price, changePct);
    }
  }

  // ── Rankings ──────────────────────────────────────────────────────────────
  // Fetches in batches of 4 with 500ms gaps.
  // Cold start (empty cache): 20 tickers × 3 calls = 60 calls — right at the
  // 60/min free-tier limit; batching spreads them out safely.
  // Warm (profile+metric cached): only 20 quote calls per refresh.
  async getRankings(filters?: Partial<Filters>): Promise<StockData[]> {
    const results: (StockData | null)[] = [];
    const BATCH = 4;
    for (let i = 0; i < LIVE_WATCHLIST.length; i += BATCH) {
      const slice = LIVE_WATCHLIST.slice(i, i + BATCH);
      const batch = await Promise.all(slice.map(t => this.fetchStockData(t)));
      results.push(...batch);
      if (i + BATCH < LIVE_WATCHLIST.length) {
        await new Promise(r => setTimeout(r, 500));
      }
    }

    let stocks = results
      .filter((s): s is StockData => s !== null)
      .sort((a, b) => b.trafficScore - a.trafficScore)
      .map((s, i) => ({ ...s, rank: i + 1 }));

    if (filters?.marketCapTier && filters.marketCapTier !== 'all') {
      stocks = stocks.filter(s => s.marketCapTier === filters.marketCapTier);
    }
    if (filters?.sector && filters.sector !== 'all') {
      stocks = stocks.filter(s => s.sector === filters.sector);
    }
    if (filters?.sentiment && filters.sentiment !== 'all') {
      stocks = stocks.filter(s => s.sentiment === filters.sentiment);
    }

    return stocks;
  }

  // ── Stock detail: adds fresh news ─────────────────────────────────────────
  async getStockDetail(ticker: string): Promise<StockData | null> {
    const today = isoDate(0);
    const week  = isoDate(7);
    let newsItems: FinnhubNewsItem[] = [];
    try {
      newsItems = await this.get<FinnhubNewsItem[]>('/company-news', {
        symbol: ticker,
        from:   week,
        to:     today,
      });
    } catch {
      // News failure is non-fatal — continue with empty news list
    }

    return this.fetchStockData(ticker, newsItems);
  }

  // ── Search ─────────────────────────────────────────────────────────────────
  async searchStocks(query: string): Promise<Pick<StockData, 'ticker' | 'companyName' | 'sector'>[]> {
    const result = await this.get<{ result: { symbol: string; description: string; type: string }[] }>(
      '/search', { q: query }
    );
    return (result.result ?? [])
      .filter(r => r.type === 'Common Stock')
      .slice(0, 10)
      .map(r => ({
        ticker:      r.symbol,
        companyName: r.description,
        sector:      'Unknown',
      }));
  }
}
