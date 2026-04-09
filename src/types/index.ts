export type Sentiment       = 'bullish' | 'bearish' | 'neutral';
export type MarketCapTier   = 'large' | 'mid' | 'small' | 'micro';
export type SortOption      = 'trafficScore' | 'discoveryScore' | 'mentionSurge' | 'volumeSpike' | 'newsSurge' | 'priceMove';
export type NewsSentiment   = 'positive' | 'negative' | 'neutral';
export type AppMode         = 'popular' | 'discovery';

export type SignalType =
  | 'newSpike'
  | 'volumeSpike'
  | 'newsFlood'
  | 'smallCapAttention'
  | 'shortSqueeze'
  | 'momentumBreak';

export interface StockSignal {
  type:    SignalType;
  labelKo: string;
  labelEn: string;
}

export interface TrafficFactors {
  trending:  number; // 0-100: position on trending lists
  social:    number; // 0-100: social mention volume surge
  news:      number; // 0-100: news article count surge
  sentiment: number; // 0-100: weighted sentiment (100 = all bullish)
  volume:    number; // 0-100: relative volume vs 20-day avg
  momentum:  number; // 0-100: short-term price momentum
}

export interface DiscoveryFactors {
  mentionSurge: number; // 0-100: mention count surge vs 7d avg
  volumeSurge:  number; // 0-100: volume spike vs avg
  newsSurge:    number; // 0-100: news article surge
  sizeBonus:    number; // 0-100: smaller cap = higher score
  novelty:      number; // 0-100: inverse of traffic score (unknown = more novel)
}

export interface NewsItem {
  id:          string;
  headline:    string;
  source:      string;
  publishedAt: string; // ISO-8601
  url?:        string;
  sentiment:   NewsSentiment;
}

export interface ChartPoint {
  time:    string;  // "09:30"
  price:   number;
  volume?: number;
}

/** OHLC candle — time is Unix seconds (UTCTimestamp for lightweight-charts) */
export interface CandlePoint {
  time:    number;
  open:    number;
  high:    number;
  low:     number;
  close:   number;
  volume?: number;
}

// ── Social sentiment extension point ─────────────────────────────────────────
// Phase 1: socialMentionSurge estimated from news proxy (current)
// Phase 2: Stocktwits  https://api.stocktwits.com/api/2/streams/symbol/{sym}.json
// Phase 3: Reddit      https://www.reddit.com/r/wallstreetbets/search.json?q={ticker}
// Phase 4: Korean      Naver Finance comments · DCInside stock boards · FMKorea
export type SocialPlatform = 'stocktwits' | 'reddit' | 'naver' | 'dcinside' | 'fmkorea';
export interface SocialMention {
  platform:  SocialPlatform;
  count:     number;
  sentiment: Sentiment;
  surgeVs7d: number; // % vs 7-day avg
  fetchedAt: string; // ISO timestamp
}

// ── Economic events extension point ──────────────────────────────────────────
// Data sources when ready: Finnhub /calendar/economic  ·  FMP /economic_calendar
export type EventImpact = 'high' | 'medium' | 'low';
export interface EconomicEvent {
  id:        string;
  titleEn:   string;
  titleKo:   string;
  date:      string;   // ISO-8601
  time?:     string;   // 'HH:MM ET'
  impact:    EventImpact;
  currency:  string;
  previous?: string;
  forecast?: string;
  actual?:   string;
}

export interface StockData {
  // Identity
  ticker:      string;
  companyName: string;
  sector:      string;
  industry:    string;
  country:     string;
  exchange:    string;

  // Sizing
  marketCap:     number;          // USD millions
  marketCapTier: MarketCapTier;

  // Price
  price:          number;
  priceChange:    number;         // absolute $
  priceChangePct: number;         // %

  // Volume
  volume:    number;
  avgVolume: number;              // 20-day avg
  relVolume: number;              // volume / avgVolume

  // 52-week range
  high52w: number;
  low52w:  number;

  // Optional fundamentals
  pe?:         number;
  beta?:       number;
  shortFloat?: number;            // % of float shorted

  // Traffic Score (popularity)
  trafficScore: number;           // 0-100 composite
  factors:      TrafficFactors;

  // Discovery Score (unusual attention vs baseline)
  discoveryScore:   number;       // 0-100 composite
  discoveryFactors: DiscoveryFactors;

  // Signals
  signals: StockSignal[];

  // Sentiment
  sentiment:        Sentiment;
  sentimentBull:    number;       // %
  sentimentBear:    number;       // %
  sentimentNeutral: number;       // %

  // Social
  socialMentions:     number;
  socialMentionSurge: number;     // % change vs 7d avg

  // News
  newsCount:  number;             // last 24h
  recentNews: NewsItem[];

  // Ranking
  rank:       number;
  rankChange: number;             // + = moved up

  // Context
  trendingReasons:    string[];
  trendingReasonsKo?: string[];
  description:        string;

  // Chart
  intradayData: ChartPoint[];  // legacy line-chart points (kept for compat)
  candleData:   CandlePoint[]; // OHLC candles (intraday 30-min by default)

  // Relative rankings
  overallRank?: number;
  sectorRank?:  number;
}

export interface Filters {
  marketCapTier:   MarketCapTier | 'all';
  sector:          string;
  sentiment:       Sentiment | 'all';
  country:         'US' | 'all';
  excludeLargeCap: boolean;  // true = exclude marketCapTier === 'large'
  signalsOnly:     boolean;  // true = only show stocks with active signals
}
