import type { StockProvider } from './types';
import type {
  StockData, TrafficFactors, NewsItem, ChartPoint, CandlePoint,
  Filters, MarketCapTier, Sentiment,
} from '@/types';
import { computeTrafficScore } from '@/lib/scoring/traffic-score';
import { computeDiscoveryScore, computeDiscoveryFactors, computeSignals } from '@/lib/scoring/discovery-score';

// ---------------------------------------------------------------------------
// Deterministic PRNG — stable chart shapes across SSR + hydration
// ---------------------------------------------------------------------------
function lcg(seed: number) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}
function tickerSeed(ticker: string): number {
  return ticker.split('').reduce((acc, c, i) => acc + c.charCodeAt(0) * (i + 1), 0);
}
function generateIntraday(ticker: string, price: number, changePct: number): ChartPoint[] {
  const rand  = lcg(tickerSeed(ticker));
  const times = ['09:30','10:00','10:30','11:00','11:30','12:00',
                  '12:30','13:00','13:30','14:00','14:30','15:00','15:30','16:00'];
  const open  = price / (1 + changePct / 100);
  const drift = (price - open) / (times.length - 1);
  const vol   = price * 0.004;
  let cur     = open;
  return times.map((time, i) => {
    if (i === times.length - 1) { cur = price; }
    else { cur += drift + (rand() - 0.5) * vol * 2; cur = Math.max(0.01, cur); }
    return { time, price: Math.round(cur * 100) / 100 };
  });
}
function generateCandles(ticker: string, price: number, changePct: number): CandlePoint[] {
  // Use a different seed offset so candles differ from the line chart
  const rand      = lcg(tickerSeed(ticker) * 31 + 7);
  const openPrice = price / (1 + changePct / 100);
  const intervals = 14; // 09:30 → 16:00, every 30 min
  // Align to today 09:30 ET (UTC-4 in EDT)
  const now       = new Date();
  const todayBase = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const base      = Math.floor(todayBase / 1000) + (9 + 4) * 3600 + 30 * 60; // 13:30 UTC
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
function capTier(mc: number): MarketCapTier {
  if (mc >= 10_000) return 'large';
  if (mc >= 2_000)  return 'mid';
  if (mc >= 300)    return 'small';
  return 'micro';
}
function deriveSentiment(bull: number, bear: number): Sentiment {
  if (bull - bear >= 20) return 'bullish';
  if (bear - bull >= 20) return 'bearish';
  return 'neutral';
}
const h = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

// ---------------------------------------------------------------------------
// Detailed stock definitions (full news + Korean reasons)
// ---------------------------------------------------------------------------
type RawDef = {
  ticker:            string;
  companyName:       string;
  sector:            string;
  industry:          string;
  marketCap:         number;
  price:             number;
  changePct:         number;
  volume:            number;
  avgVolume:         number;
  factors:           TrafficFactors;
  bull:              number;
  bear:              number;
  socialMentions:    number;
  socialSurge:       number;
  newsCount:         number;
  high52w:           number;
  low52w:            number;
  pe?:               number;
  beta?:             number;
  shortFloat?:       number;
  rankChange:        number;
  trendingReasons:   string[];
  trendingReasonsKo: string[];
  description:       string;
  news:              Omit<NewsItem, 'id'>[];
};

const RAW: RawDef[] = [
  {
    ticker: 'NVDA', companyName: 'NVIDIA Corporation',
    sector: 'Technology', industry: 'Semiconductors',
    marketCap: 2_140_000, price: 875.32, changePct: 4.21,
    volume: 52_400_000, avgVolume: 28_000_000,
    factors: { trending: 95, social: 92, news: 88, sentiment: 82, volume: 87, momentum: 91 },
    bull: 78, bear: 12, socialMentions: 145_200, socialSurge: 42, newsCount: 28,
    high52w: 974.00, low52w: 278.25, pe: 63.4, beta: 1.72, shortFloat: 0.8, rankChange: 0,
    trendingReasons: [
      'AI chip demand reaches all-time high',
      'Data center revenue +427% YoY in latest quarter',
      '3 analyst upgrades in past 24 hours',
      'Blackwell GPU backlog extends to 12+ months',
    ],
    trendingReasonsKo: [
      'AI 칩 수요 역사적 최고치 기록',
      '데이터센터 매출 전년比 427% 성장',
      '24시간 이내 애널리스트 3곳 목표주가 상향',
      'Blackwell GPU 백로그 12개월 이상 연장',
    ],
    description: 'NVIDIA designs and sells GPUs, networking hardware, and system-on-chip units for gaming, AI, data centers, and automotive markets. Dominant supplier of AI accelerator chips used by every major cloud provider.',
    news: [
      { headline: 'NVIDIA Crushes Q4 Expectations as AI Chip Demand Soars Beyond Forecasts', source: 'Reuters', publishedAt: h(2), sentiment: 'positive' },
      { headline: 'Goldman Sachs Raises NVDA Price Target to $1,100 on AI Infrastructure Tailwinds', source: 'Bloomberg', publishedAt: h(4), sentiment: 'positive' },
      { headline: 'Blackwell GPU Production Ramp Running Ahead of Schedule, CFO Confirms', source: 'CNBC', publishedAt: h(7), sentiment: 'positive' },
    ],
  },
  {
    ticker: 'TSLA', companyName: 'Tesla, Inc.',
    sector: 'Consumer Discretionary', industry: 'Electric Vehicles',
    marketCap: 793_000, price: 248.50, changePct: 3.85,
    volume: 98_500_000, avgVolume: 46_000_000,
    factors: { trending: 90, social: 95, news: 75, sentiment: 58, volume: 91, momentum: 82 },
    bull: 55, bear: 32, socialMentions: 198_500, socialSurge: 58, newsCount: 22,
    high52w: 299.29, low52w: 138.80, pe: 62.1, beta: 2.15, shortFloat: 2.8, rankChange: 2,
    trendingReasons: [
      'Cybertruck software update announcement',
      'FSD v13 beta rollout to 400K vehicles',
      'Delivery numbers beat consensus by 8%',
      'Options chain shows unusual call activity',
    ],
    trendingReasonsKo: [
      '사이버트럭 소프트웨어 업데이트 발표',
      'FSD v13 베타 40만 대 차량에 배포',
      '인도 실적 컨센서스 8% 상회',
      '옵션 체인에서 비정상적 콜옵션 매수 감지',
    ],
    description: "Tesla designs, manufactures, and sells electric vehicles, battery storage, and solar products. Also develops full self-driving software (FSD) and operates the world's largest EV supercharger network.",
    news: [
      { headline: 'Tesla FSD Version 13 Shows Major Leap in Autonomous Driving Capability', source: 'The Verge', publishedAt: h(1), sentiment: 'positive' },
      { headline: 'Tesla Cuts Model Y Prices Again Across Key European Markets', source: 'Reuters', publishedAt: h(5), sentiment: 'negative' },
      { headline: 'Elon Musk Hints at New Tesla Product Line at Annual Shareholder Meeting', source: 'Bloomberg', publishedAt: h(9), sentiment: 'neutral' },
    ],
  },
  {
    ticker: 'META', companyName: 'Meta Platforms, Inc.',
    sector: 'Communication Services', industry: 'Social Media',
    marketCap: 1_296_000, price: 512.75, changePct: 5.62,
    volume: 28_200_000, avgVolume: 17_100_000,
    factors: { trending: 88, social: 84, news: 90, sentiment: 85, volume: 76, momentum: 88 },
    bull: 72, bear: 14, socialMentions: 89_300, socialSurge: 35, newsCount: 19,
    high52w: 531.49, low52w: 279.40, pe: 25.8, beta: 1.28, shortFloat: 0.6, rankChange: -1,
    trendingReasons: [
      'Earnings beat consensus by 22% on ad revenue strength',
      'Llama 4 model released, rivals GPT-4 on benchmarks',
      'Instagram Shopping GMV hits new quarterly record',
      'Ray-Ban Meta glasses sell out globally in 48h',
    ],
    trendingReasonsKo: [
      '광고 매출 강세로 컨센서스 22% 상회',
      'Llama 4 출시, GPT-4 대비 벤치마크 성능 필적',
      '인스타그램 쇼핑 GMV 분기 사상 최고치',
      '레이밴 메타 글래스 48시간 만에 전세계 매진',
    ],
    description: 'Meta Platforms operates Facebook, Instagram, WhatsApp, and Messenger. Investing heavily in AI, augmented reality hardware, and the metaverse through its Reality Labs division.',
    news: [
      { headline: 'Meta Posts Best Quarter in History as AI Ad Targeting Drives 22% Revenue Beat', source: 'WSJ', publishedAt: h(3), sentiment: 'positive' },
      { headline: 'Meta Announces Llama 4: Open-Source AI That Rivals GPT-4 on Key Benchmarks', source: 'TechCrunch', publishedAt: h(6), sentiment: 'positive' },
      { headline: "FTC Renews Antitrust Focus on Meta's Instagram and WhatsApp Acquisitions", source: 'FT', publishedAt: h(12), sentiment: 'negative' },
    ],
  },
  {
    ticker: 'AMD', companyName: 'Advanced Micro Devices, Inc.',
    sector: 'Technology', industry: 'Semiconductors',
    marketCap: 288_000, price: 178.24, changePct: 3.12,
    volume: 58_700_000, avgVolume: 30_500_000,
    factors: { trending: 85, social: 80, news: 78, sentiment: 72, volume: 82, momentum: 78 },
    bull: 65, bear: 18, socialMentions: 72_400, socialSurge: 28, newsCount: 14,
    high52w: 227.30, low52w: 122.48, pe: 200.4, beta: 1.95, shortFloat: 1.2, rankChange: 1,
    trendingReasons: [
      'MI300X GPU capturing 15% of AI accelerator market',
      'Ryzen 9000 benchmarks beat Intel across all categories',
      'Azure partnership for custom AI chip design confirmed',
      'CEO Lisa Su unveils 2025 product roadmap',
    ],
    trendingReasonsKo: [
      'MI300X GPU, AI 가속기 시장 점유율 15% 확보',
      '라이젠 9000, 모든 카테고리서 인텔 압도 벤치마크',
      'Azure와 커스텀 AI 칩 설계 파트너십 공식 확인',
      'Lisa Su CEO, 2025년 제품 로드맵 발표',
    ],
    description: 'Advanced Micro Devices designs and manufactures microprocessors, graphics chips, and FPGAs. Competes with NVIDIA in AI/ML accelerators (MI300 series) and Intel in CPUs (Ryzen, EPYC).',
    news: [
      { headline: 'AMD MI300X Grabs 15% of AI Accelerator Market, First Major Share From NVIDIA', source: "Barron's", publishedAt: h(2), sentiment: 'positive' },
      { headline: 'AMD and Microsoft Deepen Partnership for Custom AI Chip Architecture', source: 'Bloomberg', publishedAt: h(8), sentiment: 'positive' },
    ],
  },
  {
    ticker: 'PLTR', companyName: 'Palantir Technologies Inc.',
    sector: 'Technology', industry: 'Data Analytics',
    marketCap: 53_400, price: 24.85, changePct: 7.43,
    volume: 142_600_000, avgVolume: 44_400_000,
    factors: { trending: 88, social: 90, news: 80, sentiment: 82, volume: 94, momentum: 86 },
    bull: 70, bear: 20, socialMentions: 58_200, socialSurge: 65, newsCount: 12,
    high52w: 27.50, low52w: 7.27, pe: 252.1, beta: 2.42, shortFloat: 5.2, rankChange: 3,
    trendingReasons: [
      'S&P 500 inclusion widely expected this quarter',
      '$250M Pentagon AI contract announced this morning',
      'AIP commercial revenue +30% QoQ — acceleration confirmed',
      'CEO Alex Karp purchases $4.2M in open-market shares',
    ],
    trendingReasonsKo: [
      'S&P 500 편입 이번 분기 내 광범위하게 예상',
      '오늘 아침 2억5천만 달러 규모 국방부 AI 계약 발표',
      'AIP 상업 매출 QoQ 30% 성장 — 가속 확인',
      'Alex Karp CEO 공개 시장에서 420만 달러 자사주 매입',
    ],
    description: "Palantir builds AI-powered data analytics platforms for defense, intelligence agencies, and commercial enterprises. Its AIP platform integrates large language models with classified and sensitive operational data.",
    news: [
      { headline: 'Palantir Wins $250M Pentagon AI Contract for Real-Time Battlefield Analytics', source: 'Defense News', publishedAt: h(1.5), sentiment: 'positive' },
      { headline: 'Palantir AIP Commercial Customer Count Surges 55% Quarter-Over-Quarter', source: 'Reuters', publishedAt: h(4), sentiment: 'positive' },
      { headline: 'S&P 500 Inclusion Would Drive $1.5B+ in Passive Fund Inflows to PLTR', source: 'Goldman Sachs Note', publishedAt: h(8), sentiment: 'positive' },
    ],
  },
  {
    ticker: 'SMCI', companyName: 'Super Micro Computer, Inc.',
    sector: 'Technology', industry: 'Server Hardware',
    marketCap: 57_200, price: 98.40, changePct: 8.75,
    volume: 32_400_000, avgVolume: 11_300_000,
    factors: { trending: 86, social: 72, news: 82, sentiment: 75, volume: 92, momentum: 90 },
    bull: 60, bear: 28, socialMentions: 28_400, socialSurge: 52, newsCount: 10,
    high52w: 118.76, low52w: 21.20, pe: 18.4, beta: 1.84, shortFloat: 8.5, rankChange: 4,
    trendingReasons: [
      'Major hyperscaler AI server order confirmed — value undisclosed',
      'First-to-market with NVIDIA Blackwell rack systems',
      'Revenue guidance raised $1B above prior midpoint',
      'Short squeeze dynamics: 8.5% float shorted',
    ],
    trendingReasonsKo: [
      '대형 하이퍼스케일러 AI 서버 주문 확인 — 금액 미공개',
      'NVIDIA Blackwell 랙 시스템 시장 최초 출시',
      '매출 가이던스 기존 중간값 대비 10억 달러 상향',
      '공매도 비율 8.5%로 숏 스퀴즈 역학 주목',
    ],
    description: 'Super Micro Computer designs and manufactures high-performance server and storage solutions optimized for AI workloads, cloud infrastructure, and edge computing.',
    news: [
      { headline: 'SMCI Secures Massive AI Server Order From Undisclosed Top-Tier Hyperscaler', source: 'Reuters', publishedAt: h(2), sentiment: 'positive' },
      { headline: 'Super Micro Raises Revenue Guidance $1B Above Street on AI Demand', source: 'Bloomberg', publishedAt: h(5), sentiment: 'positive' },
    ],
  },
  {
    ticker: 'COIN', companyName: 'Coinbase Global, Inc.',
    sector: 'Financials', industry: 'Crypto Exchange',
    marketCap: 56_200, price: 225.50, changePct: 5.92,
    volume: 18_500_000, avgVolume: 7_600_000,
    factors: { trending: 82, social: 86, news: 76, sentiment: 78, volume: 84, momentum: 85 },
    bull: 65, bear: 22, socialMentions: 48_700, socialSurge: 38, newsCount: 9,
    high52w: 284.51, low52w: 77.85, beta: 3.45, shortFloat: 4.2, rankChange: -2,
    trendingReasons: [
      'Bitcoin ETF inflows set a new single-day record',
      'BTC trading above $70K drives fee revenue surge',
      'New institutional custody product for sovereign funds',
      'SEC lawsuit settlement talks reportedly progressing',
    ],
    trendingReasonsKo: [
      '비트코인 ETF 자금 유입 단일일 신기록 경신',
      'BTC 7만 달러 상회로 수수료 수익 급증',
      '국부펀드 대상 신규 기관 커스터디 상품 출시',
      'SEC 소송 합의 협상 진행 중 보도',
    ],
    description: 'Coinbase is the largest US cryptocurrency exchange, offering retail and institutional trading, custody, staking, and developer infrastructure for digital assets.',
    news: [
      { headline: 'Coinbase Trading Volume Surges 180% as Bitcoin Breaks Above $70,000', source: 'Bloomberg', publishedAt: h(1), sentiment: 'positive' },
      { headline: 'Coinbase Launches Institutional Crypto Custody Across EU Regulated Markets', source: 'CoinDesk', publishedAt: h(6), sentiment: 'positive' },
    ],
  },
  {
    ticker: 'GME', companyName: 'GameStop Corp.',
    sector: 'Consumer Discretionary', industry: 'Specialty Retail',
    marketCap: 9_800, price: 22.15, changePct: 12.35,
    volume: 48_200_000, avgVolume: 5_720_000,
    factors: { trending: 84, social: 96, news: 65, sentiment: 55, volume: 98, momentum: 88 },
    bull: 45, bear: 40, socialMentions: 215_000, socialSurge: 185, newsCount: 6,
    high52w: 24.78, low52w: 9.95, beta: 1.28, shortFloat: 22.4, rankChange: 8,
    trendingReasons: [
      'Roaring Kitty posts cryptic tweet — reddit erupts',
      'Unusual $25 call buying: 10x normal options volume',
      'Short squeeze alert: 22.4% of float is short',
      'WallStreetBets trending #1 for second straight day',
    ],
    trendingReasonsKo: [
      '로링 키티 암호 트윗 — 레딧 폭발적 반응',
      '25달러 콜옵션 비정상 매수: 평소 10배 옵션 거래량',
      '숏 스퀴즈 경보: 유통주식 22.4% 공매도 포지션',
      '월스트리트베츠 이틀 연속 트렌딩 1위',
    ],
    description: 'GameStop is a specialty retailer of video games, consumer electronics, and gaming merchandise. Subject to significant retail investor attention and short-squeeze dynamics since early 2021.',
    news: [
      { headline: 'GameStop Options Market Sees Extreme Surge in $25 Call Buying', source: 'MarketWatch', publishedAt: h(0.5), sentiment: 'neutral' },
      { headline: 'Roaring Kitty Tweet Sends GameStop Shares Up 12% as WallStreetBets Mobilizes', source: 'CNBC', publishedAt: h(2), sentiment: 'positive' },
    ],
  },
  {
    ticker: 'MSFT', companyName: 'Microsoft Corporation',
    sector: 'Technology', industry: 'Enterprise Software',
    marketCap: 3_090_000, price: 415.20, changePct: 1.85,
    volume: 22_800_000, avgVolume: 20_300_000,
    factors: { trending: 78, social: 72, news: 82, sentiment: 88, volume: 62, momentum: 72 },
    bull: 82, bear: 8, socialMentions: 65_400, socialSurge: 18, newsCount: 16,
    high52w: 468.35, low52w: 362.90, pe: 36.8, beta: 0.88, shortFloat: 0.4, rankChange: 0,
    trendingReasons: [
      'Azure AI revenue reaches $5B quarterly run rate',
      'Copilot Enterprise adoption doubles in 90 days',
      'OpenAI partnership expanded to include next-gen models',
      'Gaming segment posts record quarterly revenue',
    ],
    trendingReasonsKo: [
      'Azure AI 매출 분기 실행률 50억 달러 달성',
      'Copilot Enterprise 채택률 90일 만에 2배 증가',
      'OpenAI 파트너십 차세대 모델 포함으로 확장',
      '게이밍 사업부 분기 사상 최고 매출 달성',
    ],
    description: 'Microsoft develops, licenses, and supports software, services, and devices. Key products include Windows, Microsoft 365, Azure cloud, GitHub, LinkedIn, and Xbox.',
    news: [
      { headline: 'Microsoft Azure AI Revenue Hits $5B Quarterly Run Rate Milestone', source: 'WSJ', publishedAt: h(3), sentiment: 'positive' },
      { headline: 'Microsoft Copilot Enterprise Adoption Doubles in 90 Days to 600K Seats', source: 'TechCrunch', publishedAt: h(7), sentiment: 'positive' },
    ],
  },
  {
    ticker: 'MSTR', companyName: 'MicroStrategy Incorporated',
    sector: 'Technology', industry: 'Business Intelligence',
    marketCap: 24_800, price: 1285.00, changePct: 6.48,
    volume: 5_800_000, avgVolume: 2_660_000,
    factors: { trending: 80, social: 84, news: 72, sentiment: 62, volume: 80, momentum: 88 },
    bull: 55, bear: 35, socialMentions: 38_200, socialSurge: 44, newsCount: 8,
    high52w: 1999.97, low52w: 398.46, beta: 3.22, shortFloat: 14.2, rankChange: 2,
    trendingReasons: [
      'Bitcoin crosses $70K threshold boosting BTC holdings NAV',
      'Saylor announces additional 2,000 BTC purchase at $70.4K',
      '$500M ATM equity offering to fund continued accumulation',
      'MSCI index inclusion expected next rebalancing',
    ],
    trendingReasonsKo: [
      '비트코인 7만 달러 돌파로 BTC 보유 NAV 상승',
      'Saylor, 7만400달러에 BTC 2,000개 추가 매입 발표',
      '추가 축적 위한 5억 달러 ATM 유상증자',
      'MSCI 지수 다음 리밸런싱서 편입 예상',
    ],
    description: 'MicroStrategy provides business intelligence software and has adopted a corporate strategy of using its balance sheet to accumulate Bitcoin as a primary treasury reserve asset.',
    news: [
      { headline: 'MicroStrategy Purchases Additional 2,000 Bitcoin at Average $70,450 Per Coin', source: 'CoinTelegraph', publishedAt: h(2), sentiment: 'positive' },
      { headline: 'MSTR Announces $500M At-the-Market Offering to Fund Bitcoin Strategy', source: 'Bloomberg', publishedAt: h(5), sentiment: 'neutral' },
    ],
  },
  {
    ticker: 'AAPL', companyName: 'Apple Inc.',
    sector: 'Technology', industry: 'Consumer Electronics',
    marketCap: 3_480_000, price: 228.45, changePct: -0.82,
    volume: 48_500_000, avgVolume: 51_200_000,
    factors: { trending: 72, social: 68, news: 75, sentiment: 70, volume: 58, momentum: 40 },
    bull: 62, bear: 20, socialMentions: 88_200, socialSurge: -8, newsCount: 12,
    high52w: 260.10, low52w: 164.08, pe: 31.2, beta: 1.18, shortFloat: 0.5, rankChange: -3,
    trendingReasons: [
      'Apple Intelligence feature rollout draws mixed reviews',
      'EU DMA compliance hearing scheduled for this week',
      'iPhone 16 Pro supply chain checks reportedly strong',
    ],
    trendingReasonsKo: [
      'Apple Intelligence 기능 출시, 초기 반응 엇갈려',
      'EU DMA 준수 청문회 이번 주 예정',
      'iPhone 16 Pro 공급망 현황 양호 보도',
    ],
    description: "Apple designs and sells consumer electronics (iPhone, Mac, iPad, Apple Watch), software, and digital services (App Store, iCloud, Apple TV+, Apple Pay).",
    news: [
      { headline: 'Apple Intelligence AI Features Draw Mixed Reviews From Early Adopters', source: 'The Verge', publishedAt: h(4), sentiment: 'neutral' },
      { headline: 'Apple Faces New EU Investigation Over App Store Payment Rules', source: 'Reuters', publishedAt: h(8), sentiment: 'negative' },
    ],
  },
  {
    ticker: 'SOUN', companyName: 'SoundHound AI, Inc.',
    sector: 'Technology', industry: 'AI Voice Technology',
    marketCap: 3_120, price: 8.42, changePct: 15.62,
    volume: 68_400_000, avgVolume: 12_040_000,
    factors: { trending: 86, social: 88, news: 78, sentiment: 72, volume: 95, momentum: 92 },
    bull: 62, bear: 25, socialMentions: 42_100, socialSurge: 125, newsCount: 7,
    high52w: 10.92, low52w: 1.42, beta: 2.85, shortFloat: 12.8, rankChange: 5,
    trendingReasons: [
      'NVIDIA discloses stake in 13F filing — halo effect',
      'Major restaurant chain partnership announced',
      'Revenue guidance raised 40% on automotive pipeline',
      'AI voice market poised for 3x growth by 2027',
    ],
    trendingReasonsKo: [
      'NVIDIA, 13F 공시서 SoundHound 지분 공개 — 후광 효과',
      '대형 레스토랑 체인과 파트너십 체결 발표',
      '자동차 파이프라인 기반 매출 가이던스 40% 상향',
      'AI 음성 시장 2027년까지 3배 성장 전망',
    ],
    description: "SoundHound AI develops voice AI and conversational intelligence for automotive infotainment, restaurant ordering, and smart device markets.",
    news: [
      { headline: 'NVIDIA Discloses SoundHound AI Stake Worth $3.7M in Quarterly SEC Filing', source: 'Bloomberg', publishedAt: h(1), sentiment: 'positive' },
      { headline: 'SoundHound AI Raises Revenue Guidance 40%, Cites Automotive Deal Pipeline', source: 'Reuters', publishedAt: h(5), sentiment: 'positive' },
    ],
  },
  {
    ticker: 'ARM', companyName: 'Arm Holdings plc',
    sector: 'Technology', industry: 'Semiconductor IP',
    marketCap: 152_800, price: 145.80, changePct: 3.28,
    volume: 14_200_000, avgVolume: 9_800_000,
    factors: { trending: 78, social: 72, news: 76, sentiment: 80, volume: 70, momentum: 76 },
    bull: 68, bear: 16, socialMentions: 28_400, socialSurge: 22, newsCount: 8,
    high52w: 188.75, low52w: 48.68, pe: 88.4, beta: 1.45, shortFloat: 1.2, rankChange: 1,
    trendingReasons: [
      'Record Armv9 licensing agreements with cloud hyperscalers',
      'Apple M4 royalty revenue accelerating per analyst model',
      'Qualcomm patent dispute formally resolved',
      'Custom silicon boom drives licensing fee growth',
    ],
    trendingReasonsKo: [
      '클라우드 하이퍼스케일러와 Armv9 라이선스 계약 역대 최다',
      '애플 M4 로열티 수익 가속화 — 애널리스트 모델 분석',
      '퀄컴 특허 분쟁 공식 해결',
      '커스텀 실리콘 붐이 라이선싱 수수료 성장 견인',
    ],
    description: "Arm Holdings designs and licenses CPU and GPU processor architectures. Virtually all smartphones use Arm cores; adoption is rapidly growing in servers, AI chips, and PCs.",
    news: [
      { headline: "Arm Signs Record Licensing Agreements With All Top-5 Cloud Providers", source: 'FT', publishedAt: h(3), sentiment: 'positive' },
      { headline: "Arm Wins Qualcomm Licensing Dispute — Analysts Call It Transformative", source: 'Reuters', publishedAt: h(6), sentiment: 'positive' },
    ],
  },
  {
    ticker: 'AMZN', companyName: 'Amazon.com, Inc.',
    sector: 'Consumer Discretionary', industry: 'E-Commerce / Cloud',
    marketCap: 2_080_000, price: 198.72, changePct: 2.10,
    volume: 35_800_000, avgVolume: 27_900_000,
    factors: { trending: 74, social: 68, news: 78, sentiment: 82, volume: 68, momentum: 70 },
    bull: 74, bear: 12, socialMentions: 55_200, socialSurge: 15, newsCount: 11,
    high52w: 201.20, low52w: 118.35, pe: 57.8, beta: 1.22, shortFloat: 0.4, rankChange: -1,
    trendingReasons: [
      'AWS growth reaccelerates to 17% YoY from 13% prior Q',
      'Prime Video ad tier growing 22% monthly active users',
      'Amazon Bedrock AI services seeing enterprise surge',
      'Anthropic partnership expanded with additional $2.75B',
    ],
    trendingReasonsKo: [
      'AWS 성장 전년比 17%로 재가속, 이전 분기 13% 대비 개선',
      'Prime Video 광고 티어 MAU 월 22% 성장',
      'Amazon Bedrock AI 서비스 기업 수요 급증',
      'Anthropic 파트너십 27억5천만 달러 추가 투자로 확장',
    ],
    description: "Amazon operates the world's largest e-commerce marketplace, AWS cloud computing platform, Prime Video streaming, Alexa AI assistant, and physical retail through Whole Foods.",
    news: [
      { headline: 'AWS Growth Reaccelerates to 17% in Q4, Beats Street Estimate of 16%', source: 'CNBC', publishedAt: h(4), sentiment: 'positive' },
      { headline: 'Amazon Expands Anthropic Partnership With Additional $2.75B Investment Round', source: 'Bloomberg', publishedAt: h(8), sentiment: 'positive' },
    ],
  },
  {
    ticker: 'IONQ', companyName: 'IonQ, Inc.',
    sector: 'Technology', industry: 'Quantum Computing',
    marketCap: 2_840, price: 11.25, changePct: 9.82,
    volume: 18_600_000, avgVolume: 4_400_000,
    factors: { trending: 80, social: 82, news: 74, sentiment: 68, volume: 90, momentum: 86 },
    bull: 58, bear: 28, socialMentions: 22_400, socialSurge: 88, newsCount: 6,
    high52w: 14.28, low52w: 4.01, beta: 2.12, shortFloat: 10.2, rankChange: 6,
    trendingReasons: [
      "Google's quantum supremacy claims drive sector rotation",
      'New $54.5M US Air Force research contract awarded',
      'Quantum advantage demo at international conference',
      'High short interest (10.2%) creates squeeze potential',
    ],
    trendingReasonsKo: [
      '구글 양자 우위 주장이 섹터 순환매 촉발',
      '미 공군 5,450만 달러 연구 계약 수주',
      '국제 학술대회서 양자 우위 데모 시연',
      '공매도 비율 10.2%로 스퀴즈 잠재력 보유',
    ],
    description: "IonQ develops and operates trapped-ion quantum computers. Offers quantum computing access via AWS, Azure, and Google Cloud. Focused on error correction and gate fidelity improvements.",
    news: [
      { headline: "IonQ Wins $54.5M US Air Force Quantum Computing Research Contract", source: 'Defense Daily', publishedAt: h(2), sentiment: 'positive' },
      { headline: "Google's Quantum Claims Spark Renewed Investor Interest in Pure-Play Quantum", source: 'Bloomberg', publishedAt: h(5), sentiment: 'positive' },
    ],
  },
  {
    ticker: 'BBAI', companyName: 'BigBear.ai Holdings, Inc.',
    sector: 'Technology', industry: 'AI Defense Analytics',
    marketCap: 1_220, price: 4.62, changePct: 18.45,
    volume: 42_800_000, avgVolume: 6_250_000,
    factors: { trending: 84, social: 86, news: 72, sentiment: 65, volume: 96, momentum: 94 },
    bull: 55, bear: 32, socialMentions: 18_200, socialSurge: 142, newsCount: 5,
    high52w: 5.82, low52w: 0.68, beta: 1.95, shortFloat: 15.6, rankChange: 7,
    trendingReasons: [
      'DoD contract announcement — $165M for predictive analytics',
      'Unusual $5 call options buying: 10x normal volume',
      'AI defense spending narrative driving sector rotation',
      '15.6% short float makes short squeeze plausible',
    ],
    trendingReasonsKo: [
      'DoD 1억6,500만 달러 예측 분석 계약 발표',
      '5달러 콜옵션 비정상 매수: 평소 10배 거래량',
      'AI 국방 지출 내러티브로 섹터 자금 유입',
      '유통주식 15.6%가 공매도 — 스퀴즈 가능성',
    ],
    description: "BigBear.ai provides AI-powered analytics and decision intelligence solutions for US defense, intelligence agencies, and commercial clients.",
    news: [
      { headline: "BigBear.ai Secures $165M DoD Contract for Predictive Analytics Platform", source: 'Breaking Defense', publishedAt: h(1), sentiment: 'positive' },
      { headline: "BBAI Options See 10x Normal Volume on Unusual $5 Call Buying", source: 'Market Chameleon', publishedAt: h(3), sentiment: 'neutral' },
    ],
  },
  {
    ticker: 'RIVN', companyName: 'Rivian Automotive, Inc.',
    sector: 'Consumer Discretionary', industry: 'Electric Vehicles',
    marketCap: 14_800, price: 15.85, changePct: -2.14,
    volume: 32_100_000, avgVolume: 18_200_000,
    factors: { trending: 68, social: 70, news: 65, sentiment: 42, volume: 70, momentum: 38 },
    bull: 42, bear: 42, socialMentions: 28_400, socialSurge: 12, newsCount: 7,
    high52w: 28.21, low52w: 8.26, beta: 1.68, shortFloat: 9.2, rankChange: -4,
    trendingReasons: [
      'Production guidance cut by 15K units on supply constraints',
      'Amazon delivery van fleet deployment update due',
      'Cash burn rate raises going-concern questions',
      'VW investment tranche conditions reportedly delayed',
    ],
    trendingReasonsKo: [
      '부품 부족으로 연간 생산 가이던스 1만5천 대 하향',
      '아마존 배달 밴 배포 현황 업데이트 예정',
      '현금 소진률로 계속기업 우려 부상',
      'VW 투자 트랜치 조건 지연 보도',
    ],
    description: "Rivian designs and manufactures electric vehicles including the R1T pickup truck, R1S SUV, and delivery vans under contract for Amazon.",
    news: [
      { headline: "Rivian Cuts 2024 Production Guidance by 15,000 Units on Parts Shortage", source: 'Reuters', publishedAt: h(2), sentiment: 'negative' },
      { headline: "Rivian CEO Says VW Partnership Funding Remains On Track Despite Schedule Slip", source: 'Bloomberg', publishedAt: h(5), sentiment: 'neutral' },
    ],
  },
  {
    ticker: 'HOOD', companyName: 'Robinhood Markets, Inc.',
    sector: 'Financials', industry: 'Online Brokerage',
    marketCap: 20_400, price: 22.80, changePct: 3.45,
    volume: 28_200_000, avgVolume: 14_900_000,
    factors: { trending: 72, social: 76, news: 68, sentiment: 68, volume: 80, momentum: 72 },
    bull: 58, bear: 24, socialMentions: 32_100, socialSurge: 28, newsCount: 6,
    high52w: 28.50, low52w: 10.50, pe: 32.8, beta: 2.15, shortFloat: 5.8, rankChange: 0,
    trendingReasons: [
      'Crypto trading volume triples on Bitcoin rally',
      'Active funded accounts grow 18% quarter-over-quarter',
      'New prediction markets product for sports and politics',
      'Options Gold tier expansion increases ARPU',
    ],
    trendingReasonsKo: [
      '비트코인 랠리로 암호화폐 거래량 3배 급증',
      '활성 유료 계좌 수 분기比 18% 성장',
      '스포츠·정치 예측 마켓 신규 상품 출시',
      '옵션 골드 등급 확장으로 ARPU 증가',
    ],
    description: "Robinhood offers commission-free trading of stocks, options, ETFs, and cryptocurrency via mobile and web. Also offers cash management and retirement accounts.",
    news: [
      { headline: "Robinhood Crypto Volume Triples as Bitcoin Rally Brings Back Casual Traders", source: 'CNBC', publishedAt: h(3), sentiment: 'positive' },
      { headline: "Robinhood Launches Prediction Markets for Sports, Politics, and Economics", source: 'TechCrunch', publishedAt: h(7), sentiment: 'positive' },
    ],
  },
  {
    ticker: 'SOFI', companyName: 'SoFi Technologies, Inc.',
    sector: 'Financials', industry: 'Digital Banking',
    marketCap: 9_850, price: 9.85, changePct: 2.75,
    volume: 38_400_000, avgVolume: 18_100_000,
    factors: { trending: 65, social: 68, news: 62, sentiment: 65, volume: 74, momentum: 65 },
    bull: 55, bear: 28, socialMentions: 22_400, socialSurge: 18, newsCount: 5,
    high52w: 11.19, low52w: 5.77, beta: 1.92, shortFloat: 6.4, rankChange: -1,
    trendingReasons: [
      'First profitable quarter in company history',
      'Member base grows to 9.4M — up 48% year-over-year',
      'Student loan refinancing surge as rates expected to fall',
      'Galileo payments platform wins three enterprise clients',
    ],
    trendingReasonsKo: [
      '회사 창립 이래 첫 흑자 분기 달성',
      '회원 940만 명 돌파 — 전년比 48% 성장',
      '금리 하락 기대감으로 학자금 대출 재융자 급증',
      '갈릴레오 결제 플랫폼, 기업 고객 3곳 추가 확보',
    ],
    description: "SoFi Technologies is a digital financial services company offering student/personal loan refinancing, mortgages, credit cards, brokerage, and banking products.",
    news: [
      { headline: "SoFi Posts First Profitable Quarter, Raises Full-Year Earnings Guidance", source: 'Bloomberg', publishedAt: h(4), sentiment: 'positive' },
      { headline: "SoFi Members Grow to 9.4M in Q4, Up 48% Year-Over-Year on Organic Channels", source: 'Reuters', publishedAt: h(8), sentiment: 'positive' },
    ],
  },
  {
    ticker: 'GOOGL', companyName: 'Alphabet Inc.',
    sector: 'Communication Services', industry: 'Internet Services',
    marketCap: 2_160_000, price: 175.50, changePct: 0.95,
    volume: 22_400_000, avgVolume: 25_400_000,
    factors: { trending: 65, social: 60, news: 78, sentiment: 72, volume: 52, momentum: 55 },
    bull: 68, bear: 15, socialMentions: 48_200, socialSurge: 5, newsCount: 10,
    high52w: 193.31, low52w: 120.21, pe: 24.8, beta: 1.05, shortFloat: 0.3, rankChange: -2,
    trendingReasons: [
      'Gemini Ultra 2.0 claims superiority over GPT-4',
      'YouTube ad revenue beat consensus by $800M',
      'Waymo announces expansion to 12 new US cities',
      'DOJ antitrust Search ruling imminent — binary risk',
    ],
    trendingReasonsKo: [
      'Gemini Ultra 2.0 공개, 18개 벤치마크서 GPT-4 우위 주장',
      'YouTube 광고 매출 컨센서스 대비 8억 달러 상회',
      '웨이모, 미국 12개 도시 추가 확장 발표',
      'DOJ 검색 독점 반독점 판결 임박 — 이진적 리스크',
    ],
    description: "Alphabet is the parent company of Google Search, YouTube, Google Cloud, Android OS, Google Maps, DeepMind AI research, and Waymo autonomous vehicles.",
    news: [
      { headline: "Google Unveils Gemini Ultra 2.0, Claims Lead Over GPT-4 on 18 Benchmarks", source: 'The Verge', publishedAt: h(5), sentiment: 'positive' },
      { headline: "Waymo Announces Expansion to 12 New US Cities Throughout 2025", source: 'Reuters', publishedAt: h(9), sentiment: 'positive' },
      { headline: "DOJ Antitrust Case Against Google Search Monopoly Nears Landmark Verdict", source: 'WSJ', publishedAt: h(12), sentiment: 'negative' },
    ],
  },
];

// ---------------------------------------------------------------------------
// Compact stock catalog — no detailed news (auto-generated from reasons)
// ---------------------------------------------------------------------------
type CompactDef = Omit<RawDef, 'news'>;

function autoNews(def: CompactDef): Omit<NewsItem, 'id'>[] {
  return def.trendingReasons.slice(0, 2).map((headline, i) => ({
    headline,
    source:      i === 0 ? 'Reuters' : 'Bloomberg',
    publishedAt: h(i * 4 + 2),
    sentiment:   def.changePct >= 0 ? 'positive' as const : 'negative' as const,
  }));
}

const COMPACT: CompactDef[] = [
  // ── Space & Aerospace ──────────────────────────────────────────────────────
  {
    ticker: 'RKLB', companyName: 'Rocket Lab USA, Inc.',
    sector: 'Industrials', industry: 'Space Launch',
    marketCap: 5_200, price: 10.85, changePct: 11.2,
    volume: 38_400_000, avgVolume: 14_200_000,
    factors: { trending: 82, social: 78, news: 72, sentiment: 75, volume: 85, momentum: 88 },
    bull: 65, bear: 20, socialMentions: 28_400, socialSurge: 92, newsCount: 6,
    high52w: 12.40, low52w: 3.55, beta: 2.45, shortFloat: 8.5, rankChange: 5,
    trendingReasons: [
      'NASA Artemis lunar lander contract win announced',
      'Electron rocket achieves 50th successful launch milestone',
      'Neutron medium-lift rocket on schedule for 2026',
      'Q3 revenue beats by 12% on constellation deployment surge',
    ],
    trendingReasonsKo: [
      'NASA 아르테미스 달 착륙선 계약 수주 발표',
      '일렉트론 로켓 50번째 성공적 발사 마일스톤 달성',
      '뉴트론 중형 발사체 2026년 일정대로 개발 진행',
      '3분기 매출 컨센서스 12% 상회',
    ],
    description: 'Rocket Lab is a small satellite launch provider and spacecraft manufacturer. Operates Electron rockets and is developing the larger Neutron rocket for larger payloads.',

  },
  {
    ticker: 'ASTS', companyName: 'AST SpaceMobile, Inc.',
    sector: 'Communication Services', industry: 'Satellite Broadband',
    marketCap: 6_800, price: 28.45, changePct: 18.5,
    volume: 52_800_000, avgVolume: 12_800_000,
    factors: { trending: 88, social: 84, news: 76, sentiment: 80, volume: 94, momentum: 92 },
    bull: 72, bear: 18, socialMentions: 38_200, socialSurge: 148, newsCount: 8,
    high52w: 34.20, low52w: 4.82, beta: 3.12, shortFloat: 11.4, rankChange: 9,
    trendingReasons: [
      'AT&T and Verizon announce commercial service agreements',
      'BlueBird satellite constellation achieves 4G from space',
      'SpaceX Starship partnership confirmed for next launch',
      'Coverage of 2.4B "unconnectable" people — TAM narrative',
    ],
    trendingReasonsKo: [
      'AT&T·버라이즌 상업 서비스 계약 체결 발표',
      '블루버드 위성 성단, 우주에서 4G 연결 성공',
      '다음 발사를 위한 스페이스X 스타십 파트너십 확인',
      '"연결 불가" 24억 명 커버리지 — 거대 TAM 내러티브',
    ],
    description: 'AST SpaceMobile is building a space-based cellular broadband network that connects directly to standard mobile phones via large satellite arrays.',

  },
  {
    ticker: 'LUNR', companyName: 'Intuitive Machines, Inc.',
    sector: 'Industrials', industry: 'Space Exploration',
    marketCap: 980, price: 8.42, changePct: 22.5,
    volume: 28_200_000, avgVolume: 5_400_000,
    factors: { trending: 86, social: 80, news: 74, sentiment: 72, volume: 96, momentum: 94 },
    bull: 62, bear: 24, socialMentions: 18_400, socialSurge: 182, newsCount: 5,
    high52w: 11.20, low52w: 2.48, beta: 2.85, shortFloat: 12.2, rankChange: 11,
    trendingReasons: [
      'IM-2 lunar lander confirms successful Moon touchdown',
      'NASA CLPS contract expanded by $150M for IM-3 mission',
      'High short interest (12.2%) creates squeeze potential',
      'Moon economy narrative drives sector buying',
    ],
    trendingReasonsKo: [
      'IM-2 달 착륙선 달 표면 착지 성공 확인',
      'NASA CLPS 계약 IM-3 미션으로 1억5천만 달러 확대',
      '높은 공매도 비율 (12.2%)로 스퀴즈 잠재력 보유',
      '달 경제 내러티브로 섹터 매수세 유입',
    ],
    description: 'Intuitive Machines designs and operates lunar landers and provides space infrastructure services under NASA\'s Commercial Lunar Payload Services (CLPS) program.',

  },
  {
    ticker: 'JOBY', companyName: 'Joby Aviation, Inc.',
    sector: 'Industrials', industry: 'Air Mobility',
    marketCap: 4_200, price: 6.85, changePct: 9.2,
    volume: 22_400_000, avgVolume: 8_200_000,
    factors: { trending: 76, social: 74, news: 68, sentiment: 70, volume: 82, momentum: 80 },
    bull: 60, bear: 22, socialMentions: 22_100, socialSurge: 68, newsCount: 5,
    high52w: 8.20, low52w: 3.15, beta: 2.25, shortFloat: 6.8, rankChange: 4,
    trendingReasons: [
      'FAA type certificate application moves to final phase',
      'Toyota invests additional $500M in Joby partnership',
      'Dubai launch partner signed for 2025 commercial service',
      'Air Force AGILITY Prime contract extended',
    ],
    trendingReasonsKo: [
      'FAA 형식 인증 신청 최종 단계로 진입',
      '토요타, Joby 파트너십에 5억 달러 추가 투자',
      '두바이 2025년 상업 서비스를 위한 론치 파트너 체결',
      '공군 AGILITY Prime 계약 연장',
    ],
    description: 'Joby Aviation is developing an all-electric vertical takeoff and landing (eVTOL) aircraft for commercial air taxi service in US and international cities.',

  },
  {
    ticker: 'ACHR', companyName: 'Archer Aviation Inc.',
    sector: 'Industrials', industry: 'eVTOL Aircraft',
    marketCap: 2_800, price: 5.42, changePct: 14.8,
    volume: 32_400_000, avgVolume: 7_800_000,
    factors: { trending: 80, social: 78, news: 72, sentiment: 74, volume: 92, momentum: 88 },
    bull: 64, bear: 22, socialMentions: 18_200, socialSurge: 112, newsCount: 6,
    high52w: 7.85, low52w: 2.42, beta: 2.85, shortFloat: 9.8, rankChange: 7,
    trendingReasons: [
      'United Airlines expands pre-order to 200 aircraft',
      'Stellantis manufacturing partnership enters full production',
      'Abu Dhabi launch partner announced for MENA expansion',
      'FAA certification expected ahead of 2025 deadline',
    ],
    trendingReasonsKo: [
      '유나이티드 항공, 사전 주문 200대로 확대',
      '스텔란티스 제조 파트너십 본격 생산 단계 진입',
      '아부다비 MENA 확장 런치 파트너 발표',
      'FAA 인증 2025년 기한 내 취득 기대',
    ],
    description: 'Archer Aviation is building the Midnight eVTOL aircraft for urban air mobility. Has partnerships with United Airlines (launch customer) and Stellantis (manufacturing partner).',

  },
  // ── Nuclear & Clean Energy ─────────────────────────────────────────────────
  {
    ticker: 'OKLO', companyName: 'Oklo Inc.',
    sector: 'Utilities', industry: 'Nuclear Power',
    marketCap: 3_400, price: 22.85, changePct: 15.2,
    volume: 18_200_000, avgVolume: 5_400_000,
    factors: { trending: 84, social: 80, news: 76, sentiment: 78, volume: 90, momentum: 88 },
    bull: 70, bear: 18, socialMentions: 28_200, socialSurge: 105, newsCount: 7,
    high52w: 28.50, low52w: 5.82, beta: 2.45, shortFloat: 7.2, rankChange: 6,
    trendingReasons: [
      'Sam Altman chair secures $1.2B AI data center power deal',
      'NRC license application enters final review stage',
      'Microsoft signs 10-year nuclear power supply agreement',
      'AI power demand narrative drives nuclear sector rotation',
    ],
    trendingReasonsKo: [
      '샘 알트만 의장, 12억 달러 AI 데이터센터 전력 계약 확보',
      'NRC 라이선스 신청 최종 심사 단계 진입',
      '마이크로소프트 10년 핵에너지 공급 계약 체결',
      'AI 전력 수요 내러티브로 원자력 섹터 순환매',
    ],
    description: 'Oklo develops fast fission small modular reactors (SMRs) for clean, affordable energy. Backed by Sam Altman (OpenAI CEO) and targeting AI data center power supply.',

  },
  {
    ticker: 'CEG', companyName: 'Constellation Energy Corp.',
    sector: 'Utilities', industry: 'Nuclear Power',
    marketCap: 85_200, price: 242.50, changePct: 6.8,
    volume: 8_200_000, avgVolume: 3_400_000,
    factors: { trending: 78, social: 72, news: 80, sentiment: 82, volume: 82, momentum: 80 },
    bull: 75, bear: 12, socialMentions: 22_400, socialSurge: 55, newsCount: 9,
    high52w: 265.80, low52w: 82.44, pe: 28.5, beta: 0.95, shortFloat: 1.8, rankChange: 3,
    trendingReasons: [
      'Microsoft restarts Three Mile Island for AI data center power',
      'Nuclear power renaissance driven by AI electricity demand',
      'Zero-carbon baseline power commands premium pricing',
      'S&P 500 addition drives passive fund inflows',
    ],
    trendingReasonsKo: [
      '마이크로소프트, AI 데이터센터 전력 공급 위해 쓰리마일아일랜드 재가동',
      'AI 전력 수요로 원자력 르네상스 시대 도래',
      '무탄소 기저 전력, 프리미엄 가격 형성',
      'S&P 500 편입으로 패시브 펀드 자금 유입',
    ],
    description: 'Constellation Energy is the largest nuclear power producer in the United States, operating 21 nuclear reactors across 12 plants.',

  },
  {
    ticker: 'FSLR', companyName: 'First Solar, Inc.',
    sector: 'Energy', industry: 'Solar Technology',
    marketCap: 22_400, price: 209.80, changePct: 5.5,
    volume: 4_200_000, avgVolume: 2_800_000,
    factors: { trending: 72, social: 68, news: 74, sentiment: 76, volume: 72, momentum: 74 },
    bull: 68, bear: 16, socialMentions: 14_200, socialSurge: 38, newsCount: 6,
    high52w: 265.42, low52w: 138.74, pe: 18.4, beta: 1.22, shortFloat: 3.2, rankChange: 2,
    trendingReasons: [
      'IRA domestic content bonus drives margin expansion',
      'US manufacturing capacity expands to 10GW annually',
      'DOE loan guarantee for Ohio Fab 3 facility confirmed',
      'Utility-scale solar bookings at record backlog',
    ],
    trendingReasonsKo: [
      'IRA 국내 생산 보너스로 마진 확대',
      '미국 제조 용량 연간 10GW로 확장',
      '오하이오 Fab 3 시설 DOE 대출 보증 확인',
      '유틸리티 규모 태양광 수주 잔고 사상 최고',
    ],
    description: 'First Solar manufactures and deploys thin-film photovoltaic solar panels. Operates US-based manufacturing facilities, benefiting significantly from the Inflation Reduction Act.',

  },
  // ── Biotech & Health Care ──────────────────────────────────────────────────
  {
    ticker: 'RXRX', companyName: 'Recursion Pharmaceuticals, Inc.',
    sector: 'Health Care', industry: 'AI Drug Discovery',
    marketCap: 3_800, price: 9.85, changePct: 14.2,
    volume: 28_200_000, avgVolume: 8_200_000,
    factors: { trending: 80, social: 76, news: 72, sentiment: 70, volume: 88, momentum: 86 },
    bull: 62, bear: 24, socialMentions: 18_200, socialSurge: 98, newsCount: 5,
    high52w: 12.85, low52w: 3.52, beta: 1.95, shortFloat: 8.2, rankChange: 5,
    trendingReasons: [
      'NVIDIA partnership for AI drug discovery expands',
      'Phase 2 REC-994 trial shows 40% reduction in seizures',
      'Tempus AI collaboration for oncology pipeline',
      'AI-discovered molecule enters first human trial',
    ],
    trendingReasonsKo: [
      'NVIDIA와 AI 신약 발견 파트너십 확대',
      'REC-994 2상 임상, 발작 40% 감소 확인',
      '종양학 파이프라인을 위한 Tempus AI 협력',
      'AI가 발견한 분자 첫 임상 진입',
    ],
    description: 'Recursion Pharmaceuticals combines biology, chemistry, and AI to industrialize drug discovery. Has large-scale wet lab operations generating massive biological datasets.',

  },
  {
    ticker: 'IOVA', companyName: 'Iovance Biotherapeutics, Inc.',
    sector: 'Health Care', industry: 'Immunotherapy',
    marketCap: 3_200, price: 16.85, changePct: 22.5,
    volume: 18_400_000, avgVolume: 5_200_000,
    factors: { trending: 82, social: 74, news: 80, sentiment: 78, volume: 92, momentum: 90 },
    bull: 68, bear: 18, socialMentions: 12_400, socialSurge: 142, newsCount: 6,
    high52w: 22.40, low52w: 6.82, beta: 1.85, shortFloat: 9.5, rankChange: 8,
    trendingReasons: [
      'FDA approves Amtagvi — first TIL cell therapy for solid tumors',
      'Phase 3 TILVANCE trial shows 30% response rate vs standard',
      'Commercial launch accelerating — 50 centers activated',
      'Pipeline expansion into NSCLC and gastric cancer',
    ],
    trendingReasonsKo: [
      'FDA, 고형암 최초 TIL 세포 치료제 Amtagvi 승인',
      'TILVANCE 3상 임상, 표준 치료 대비 30% 반응률 확인',
      '상업화 가속 — 50개 센터 활성화',
      '비소세포폐암 및 위암으로 파이프라인 확장',
    ],
    description: 'Iovance Biotherapeutics develops tumor-infiltrating lymphocyte (TIL) cell therapies for cancer. Afami-cel (Amtagvi) is its first FDA-approved product for melanoma.',

  },
  {
    ticker: 'NTRA', companyName: 'Natera, Inc.',
    sector: 'Health Care', industry: 'Genomic Testing',
    marketCap: 12_400, price: 102.50, changePct: 8.5,
    volume: 4_200_000, avgVolume: 2_800_000,
    factors: { trending: 74, social: 68, news: 72, sentiment: 78, volume: 76, momentum: 78 },
    bull: 70, bear: 14, socialMentions: 8_400, socialSurge: 55, newsCount: 5,
    high52w: 118.40, low52w: 52.82, beta: 1.45, shortFloat: 4.8, rankChange: 3,
    trendingReasons: [
      'Signatera ctDNA test shows 100% specificity for cancer recurrence',
      'CMS expands Medicare reimbursement to 12 cancer types',
      'Q3 revenue +42% YoY driven by Panorama prenatal test growth',
      'Oncology division to surpass NIPT revenue in 2025',
    ],
    trendingReasonsKo: [
      'Signatera ctDNA 검사, 암 재발 100% 특이도 확인',
      'CMS, 메디케어 급여 12개 암 유형으로 확대',
      '3분기 매출 전년比 42% 성장, Panorama 산전 검사 주도',
      '종양학 사업부, 2025년 NIPT 매출 초과 전망',
    ],
    description: 'Natera provides cell-free DNA testing for prenatal care (Panorama), oncology (Signatera ctDNA monitoring), and organ health.',

  },
  {
    ticker: 'TMDX', companyName: 'TransMedics Group, Inc.',
    sector: 'Health Care', industry: 'Organ Transplant',
    marketCap: 2_400, price: 85.40, changePct: 28.5,
    volume: 8_200_000, avgVolume: 2_200_000,
    factors: { trending: 84, social: 72, news: 78, sentiment: 80, volume: 94, momentum: 92 },
    bull: 72, bear: 16, socialMentions: 8_200, socialSurge: 182, newsCount: 5,
    high52w: 98.40, low52w: 38.52, beta: 1.85, shortFloat: 12.5, rankChange: 10,
    trendingReasons: [
      'OCS Heart device shows 30% survival improvement in trial',
      'Liver transplant volumes up 65% year-over-year',
      'National Organ Care System network reaches 80 centers',
      'Organ aviation subsidiary hitting profitability',
    ],
    trendingReasonsKo: [
      'OCS 심장 장치, 임상에서 생존율 30% 향상 확인',
      '간이식 건수 전년比 65% 증가',
      '국가 장기관리시스템 네트워크 80개 센터 달성',
      '장기 항공 자회사 수익성 달성',
    ],
    description: 'TransMedics Group develops and markets the Organ Care System (OCS), which maintains donor organs in a warm, functional state during transport to dramatically improve transplant outcomes.',

  },
  {
    ticker: 'HIMS', companyName: 'Hims & Hers Health, Inc.',
    sector: 'Health Care', industry: 'Digital Health',
    marketCap: 5_800, price: 20.85, changePct: 12.5,
    volume: 22_400_000, avgVolume: 8_200_000,
    factors: { trending: 78, social: 82, news: 70, sentiment: 72, volume: 86, momentum: 84 },
    bull: 65, bear: 22, socialMentions: 28_400, socialSurge: 88, newsCount: 6,
    high52w: 28.40, low52w: 8.85, beta: 2.45, shortFloat: 8.8, rankChange: 5,
    trendingReasons: [
      'GLP-1 personalized weight loss platform launches',
      'Subscriber count surpasses 1.5M — up 38% YoY',
      'Mental health offering expansion drives ARPU growth',
      'Compounded semaglutide product drives 200% revenue spike',
    ],
    trendingReasonsKo: [
      'GLP-1 개인화 체중 감량 플랫폼 런칭',
      '구독자 수 150만 명 돌파 — 전년比 38% 성장',
      '정신건강 서비스 확장으로 ARPU 성장',
      '복합 세마글루타이드 제품으로 매출 200% 급증',
    ],
    description: 'Hims & Hers Health is a telehealth platform offering personalized health and wellness treatments for hair loss, ED, mental health, and weight management.',

  },
  // ── Semiconductors (niche) ─────────────────────────────────────────────────
  {
    ticker: 'ALAB', companyName: 'Astera Labs, Inc.',
    sector: 'Technology', industry: 'Semiconductor Connectivity',
    marketCap: 14_200, price: 55.85, changePct: 18.5,
    volume: 12_200_000, avgVolume: 3_400_000,
    factors: { trending: 86, social: 78, news: 76, sentiment: 80, volume: 90, momentum: 92 },
    bull: 72, bear: 14, socialMentions: 18_200, socialSurge: 128, newsCount: 6,
    high52w: 72.40, low52w: 22.52, beta: 2.15, shortFloat: 6.2, rankChange: 8,
    trendingReasons: [
      'PCIe 6.0 connectivity chips win 3 hyperscaler design wins',
      'Revenue beats by 28% as AI infrastructure buildout accelerates',
      'CXL 3.1 memory expansion chip sampling at all top OEMs',
      'IPO lockup expiry passes without significant selling',
    ],
    trendingReasonsKo: [
      'PCIe 6.0 연결 칩, 하이퍼스케일러 3곳 설계 채택 확보',
      '매출 컨센서스 28% 상회, AI 인프라 구축 가속화',
      'CXL 3.1 메모리 확장 칩, 모든 주요 OEM 샘플링',
      'IPO 락업 만료 후 유의미한 매도 없이 통과',
    ],
    description: 'Astera Labs designs semiconductor connectivity solutions for AI and cloud infrastructure, including PCIe and CXL retimers and switches for data center fabric.',

  },
  {
    ticker: 'CRDO', companyName: 'Credo Technology Group Holding Ltd.',
    sector: 'Technology', industry: 'Semiconductors',
    marketCap: 5_200, price: 42.85, changePct: 14.2,
    volume: 8_200_000, avgVolume: 3_200_000,
    factors: { trending: 78, social: 72, news: 70, sentiment: 76, volume: 84, momentum: 86 },
    bull: 68, bear: 16, socialMentions: 8_200, socialSurge: 85, newsCount: 4,
    high52w: 58.40, low52w: 22.48, beta: 1.95, shortFloat: 5.2, rankChange: 5,
    trendingReasons: [
      'High-speed SerDes wins for 800G AI fabric switches',
      'Microsoft Azure data center cable wins disclosed',
      'Q3 results beat on 200% revenue growth from new sockets',
      'Active electrical cable (AEC) product line scaling rapidly',
    ],
    trendingReasonsKo: [
      '800G AI 패브릭 스위치용 고속 SerDes 채택 확보',
      '마이크로소프트 Azure 데이터센터 케이블 수주 공개',
      '신규 소켓 기반 3분기 매출 200% 성장으로 어닝 비트',
      '능동형 전기 케이블(AEC) 제품군 급속 확장',
    ],
    description: 'Credo Technology develops high-speed connectivity solutions including SerDes chiplets and active electrical cables for data center AI networking infrastructure.',

  },
  // ── Social / Consumer ──────────────────────────────────────────────────────
  {
    ticker: 'RDDT', companyName: 'Reddit, Inc.',
    sector: 'Communication Services', industry: 'Social Media',
    marketCap: 26_400, price: 112.85, changePct: 10.5,
    volume: 8_200_000, avgVolume: 3_800_000,
    factors: { trending: 82, social: 88, news: 76, sentiment: 74, volume: 82, momentum: 86 },
    bull: 65, bear: 22, socialMentions: 42_400, socialSurge: 72, newsCount: 8,
    high52w: 136.40, low52w: 38.28, pe: 85.2, beta: 2.25, shortFloat: 6.5, rankChange: 4,
    trendingReasons: [
      'First quarterly profit since IPO — advertising accelerates',
      'AI licensing deal with Google expanded to $60M/year',
      'Daily active user growth +22% outpaces expectations',
      'Data licensing revenue emerging as new high-margin stream',
    ],
    trendingReasonsKo: [
      'IPO 이후 첫 분기 흑자 — 광고 수익 가속화',
      '구글 AI 라이선스 계약 연간 6천만 달러로 확대',
      'DAU 성장률 22%, 컨센서스 상회',
      '데이터 라이선스 매출, 고마진 신규 수입원으로 부상',
    ],
    description: 'Reddit is a social network and content aggregation platform organized into communities (subreddits). Monetizes through advertising, data licensing (for AI training), and Reddit Premium subscriptions.',

  },
  {
    ticker: 'RBLX', companyName: 'Roblox Corporation',
    sector: 'Technology', industry: 'Gaming Platform',
    marketCap: 22_400, price: 36.85, changePct: 6.2,
    volume: 8_200_000, avgVolume: 5_200_000,
    factors: { trending: 72, social: 78, news: 65, sentiment: 68, volume: 72, momentum: 68 },
    bull: 60, bear: 24, socialMentions: 32_400, socialSurge: 42, newsCount: 5,
    high52w: 45.80, low52w: 23.48, beta: 2.05, shortFloat: 4.8, rankChange: 1,
    trendingReasons: [
      'DAUs cross 100M milestone for first time',
      'Advertising platform launches, targeting $1B+ new TAM',
      'AI-powered creator tools drive 30% content creation surge',
      'International expansion drives 40% of new user growth',
    ],
    trendingReasonsKo: [
      'DAU 1억 명 돌파 사상 첫 기록',
      '광고 플랫폼 런칭, 10억 달러+ 신규 TAM 공략',
      'AI 크리에이터 도구로 콘텐츠 생산 30% 급증',
      '해외 확장이 신규 사용자 성장의 40% 견인',
    ],
    description: 'Roblox is an online gaming platform that lets users create and play 3D experiences. Monetizes through Robux virtual currency and developer revenue sharing.',

  },
  {
    ticker: 'CELH', companyName: 'Celsius Holdings, Inc.',
    sector: 'Consumer Staples', industry: 'Energy Beverages',
    marketCap: 5_200, price: 27.85, changePct: -8.5,
    volume: 8_200_000, avgVolume: 6_200_000,
    factors: { trending: 58, social: 62, news: 55, sentiment: 42, volume: 62, momentum: 35 },
    bull: 40, bear: 45, socialMentions: 12_400, socialSurge: -22, newsCount: 4,
    high52w: 98.52, low52w: 22.48, pe: 32.5, beta: 1.85, shortFloat: 7.5, rankChange: -6,
    trendingReasons: [
      'PepsiCo resets inventory levels — headwind persists',
      'International expansion below expectations in key markets',
      'Share loss to competitors Monster and Ghost Energy',
      'Valuation re-rating risk as growth slows from 100%+ pace',
    ],
    trendingReasonsKo: [
      '펩시코 재고 조정 지속 — 역풍 계속',
      '주요 시장 해외 확장 기대 이하',
      '몬스터 및 고스트 에너지에 시장 점유율 잠식',
      '성장 둔화로 밸류에이션 재평가 리스크',
    ],
    description: 'Celsius Holdings produces and markets fitness energy drinks. Distribution agreement with PepsiCo (2022) drove hypergrowth; managing through an inventory correction cycle.',

  },
  {
    ticker: 'SNAP', companyName: 'Snap Inc.',
    sector: 'Communication Services', industry: 'Social Media',
    marketCap: 18_200, price: 11.85, changePct: -4.2,
    volume: 28_200_000, avgVolume: 22_400_000,
    factors: { trending: 60, social: 65, news: 58, sentiment: 42, volume: 62, momentum: 38 },
    bull: 38, bear: 42, socialMentions: 22_400, socialSurge: -12, newsCount: 6,
    high52w: 18.52, low52w: 8.28, beta: 1.85, shortFloat: 6.2, rankChange: -4,
    trendingReasons: [
      'Q3 ARPU misses by 8% on advertising platform competition',
      'Subscription tier growth offset by declining ad revenue',
      'Layoffs announced — 10% of workforce to be cut',
      'AR glasses pivot hits regulatory and supply hurdles',
    ],
    trendingReasonsKo: [
      '3분기 ARPU 광고 플랫폼 경쟁으로 8% 미달',
      '구독 성장이 광고 매출 감소를 일부 상쇄',
      '인력 10% 감원 발표',
      'AR 안경 피봇, 규제 및 공급 장벽 직면',
    ],
    description: 'Snap Inc. operates Snapchat, a multimedia messaging app focused on photo/video messaging, Stories, and augmented reality features. Also developing AR hardware.',

  },
  // ── Crypto Mining ──────────────────────────────────────────────────────────
  {
    ticker: 'RIOT', companyName: 'Riot Platforms, Inc.',
    sector: 'Technology', industry: 'Bitcoin Mining',
    marketCap: 4_200, price: 11.85, changePct: 18.2,
    volume: 52_400_000, avgVolume: 18_200_000,
    factors: { trending: 84, social: 86, news: 74, sentiment: 75, volume: 92, momentum: 90 },
    bull: 65, bear: 25, socialMentions: 28_400, socialSurge: 125, newsCount: 6,
    high52w: 18.52, low52w: 6.48, beta: 3.85, shortFloat: 10.2, rankChange: 8,
    trendingReasons: [
      'Bitcoin halving reduces supply — hashrate wars intensify',
      'Kentucky facility expansion adds 1.2 EH/s capacity',
      'BTC treasury holdings at record 8,490 BTC',
      'Power purchase agreement locks in sub-3-cent electricity',
    ],
    trendingReasonsKo: [
      '비트코인 반감기로 공급 감소 — 해시레이트 경쟁 심화',
      '켄터키 시설 확장으로 1.2 EH/s 용량 추가',
      'BTC 보유고 8,490 BTC 사상 최고치',
      '전력 구매 계약으로 kWh당 3센트 이하 전기료 확보',
    ],
    description: 'Riot Platforms is one of the largest Bitcoin mining companies in the US, operating large-scale facilities in Texas and Kentucky.',

  },
  {
    ticker: 'MARA', companyName: 'Marathon Digital Holdings, Inc.',
    sector: 'Technology', industry: 'Bitcoin Mining',
    marketCap: 5_800, price: 22.85, changePct: 15.5,
    volume: 42_400_000, avgVolume: 14_200_000,
    factors: { trending: 82, social: 84, news: 72, sentiment: 72, volume: 90, momentum: 88 },
    bull: 62, bear: 28, socialMentions: 22_400, socialSurge: 108, newsCount: 5,
    high52w: 36.52, low52w: 8.48, beta: 3.65, shortFloat: 12.5, rankChange: 6,
    trendingReasons: [
      'BTC holdings reach 15,741 coins — HODL strategy vindicated',
      'Abu Dhabi mining facility under development at 50MW',
      'Hash rate increases 80% year-over-year to 27 EH/s',
      'Post-halving economics improve as inefficient miners exit',
    ],
    trendingReasonsKo: [
      'BTC 보유고 1만5,741개 달성 — HODL 전략 입증',
      '아부다비 50MW 채굴 시설 개발 중',
      '해시레이트 전년比 80% 증가, 27 EH/s 달성',
      '반감기 이후 비효율 채굴업체 퇴출로 경제성 개선',
    ],
    description: 'Marathon Digital Holdings is a Bitcoin mining company that mines and holds Bitcoin. Also expanding into energy infrastructure and AI compute services.',

  },
  {
    ticker: 'CLSK', companyName: 'CleanSpark, Inc.',
    sector: 'Technology', industry: 'Bitcoin Mining',
    marketCap: 2_200, price: 14.85, changePct: 16.8,
    volume: 28_200_000, avgVolume: 8_200_000,
    factors: { trending: 78, social: 80, news: 68, sentiment: 70, volume: 88, momentum: 86 },
    bull: 60, bear: 28, socialMentions: 14_200, socialSurge: 112, newsCount: 4,
    high52w: 24.52, low52w: 6.48, beta: 3.45, shortFloat: 11.2, rankChange: 5,
    trendingReasons: [
      'Georgia mining campus reaches 20 EH/s target',
      'BTC holdings up 45% since last quarter to 7,624 coins',
      'Halving efficiency advantages over competitors',
      'Green energy grid integration improves ESG profile',
    ],
    trendingReasonsKo: [
      '조지아 채굴 캠퍼스 20 EH/s 목표 달성',
      'BTC 보유고 전분기比 45% 증가, 7,624개 달성',
      '반감기 이후 경쟁사 대비 효율 우위',
      '친환경 에너지 그리드 통합으로 ESG 프로필 개선',
    ],
    description: 'CleanSpark is a Bitcoin mining company focused on sustainable mining practices. Operates large campus-style mining facilities in Georgia and Wyoming.',

  },
  // ── AI / Enterprise Software ───────────────────────────────────────────────
  {
    ticker: 'AI', companyName: 'C3.ai, Inc.',
    sector: 'Technology', industry: 'AI Enterprise Software',
    marketCap: 3_400, price: 28.85, changePct: 12.5,
    volume: 14_200_000, avgVolume: 6_200_000,
    factors: { trending: 78, social: 76, news: 72, sentiment: 68, volume: 82, momentum: 80 },
    bull: 60, bear: 28, socialMentions: 14_200, socialSurge: 82, newsCount: 5,
    high52w: 40.48, low52w: 18.52, beta: 2.25, shortFloat: 10.2, rankChange: 4,
    trendingReasons: [
      'DoD AI and ML prime contract win worth $500M',
      'Pilot-to-subscription conversion rate improves to 22%',
      'Federal vertical now 45% of total revenue',
      'Ticker symbol drives retail interest spikes on AI news days',
    ],
    trendingReasonsKo: [
      '국방부 AI·ML 주계약 5억 달러 수주',
      '파일럿-구독 전환율 22%로 개선',
      '연방 정부 부문이 전체 매출의 45% 차지',
      '티커 "AI"로 AI 뉴스 당일 소매 투자자 급증',
    ],
    description: 'C3.ai is an enterprise AI software company providing pre-built AI applications for industries including energy, financial services, manufacturing, and government.',

  },
  {
    ticker: 'PATH', companyName: 'UiPath Inc.',
    sector: 'Technology', industry: 'Enterprise Automation',
    marketCap: 12_200, price: 15.85, changePct: 11.5,
    volume: 14_200_000, avgVolume: 7_200_000,
    factors: { trending: 72, social: 68, news: 70, sentiment: 72, volume: 78, momentum: 74 },
    bull: 65, bear: 20, socialMentions: 12_200, socialSurge: 58, newsCount: 5,
    high52w: 22.48, low52w: 10.52, beta: 1.85, shortFloat: 3.2, rankChange: 3,
    trendingReasons: [
      'Agentic AI platform integrates with Claude and GPT-4',
      'ARR reaches $1.55B — 22% growth reignites bull thesis',
      'SAP and ServiceNow partnerships drive enterprise adoption',
      'Buyback program $500M announced — signals confidence',
    ],
    trendingReasonsKo: [
      '에이전틱 AI 플랫폼, Claude 및 GPT-4와 통합',
      'ARR 15억5천만 달러 달성 — 22% 성장으로 상승 근거 재점화',
      'SAP·ServiceNow 파트너십이 기업 채택 견인',
      '5억 달러 자사주 매입 프로그램 발표 — 자신감 시그널',
    ],
    description: 'UiPath provides a platform for robotic process automation (RPA) and is expanding into agentic AI, combining AI models with automated workflow execution.',

  },
  // ── Fintech / Digital Media ────────────────────────────────────────────────
  {
    ticker: 'DJT', companyName: 'Trump Media & Technology Group Corp.',
    sector: 'Communication Services', industry: 'Social Media',
    marketCap: 5_800, price: 24.85, changePct: 22.5,
    volume: 48_200_000, avgVolume: 15_200_000,
    factors: { trending: 92, social: 94, news: 82, sentiment: 48, volume: 96, momentum: 90 },
    bull: 45, bear: 42, socialMentions: 88_200, socialSurge: 195, newsCount: 8,
    high52w: 79.38, low52w: 12.15, beta: 1.45, shortFloat: 18.5, rankChange: 12,
    trendingReasons: [
      'Truth Social election narrative drives retail surge',
      'Unusual $30 call buying: 15x normal options volume',
      'Short interest remains elevated at 18.5% of float',
      'Social media trending score highest since IPO',
    ],
    trendingReasonsKo: [
      'Truth Social 선거 내러티브로 소매 투자자 급등',
      '30달러 콜옵션 비정상 매수: 평소 15배 옵션 거래량',
      '공매도 비율 유통주식의 18.5% — 높은 수준 유지',
      '소셜 미디어 트렌딩 점수 IPO 이후 최고치',
    ],
    description: 'Trump Media & Technology Group operates Truth Social, a social media platform. Stock primarily driven by retail sentiment around political events and news cycles.',

  },
  {
    ticker: 'DOCS', companyName: 'Doximity, Inc.',
    sector: 'Health Care', industry: 'Digital Health Platform',
    marketCap: 10_200, price: 50.85, changePct: 9.2,
    volume: 4_200_000, avgVolume: 2_800_000,
    factors: { trending: 70, social: 65, news: 68, sentiment: 78, volume: 74, momentum: 72 },
    bull: 70, bear: 14, socialMentions: 8_200, socialSurge: 45, newsCount: 4,
    high52w: 62.48, low52w: 28.52, pe: 42.5, beta: 1.25, shortFloat: 3.2, rankChange: 2,
    trendingReasons: [
      'AI-powered clinical notes tool reaches 1M physicians',
      'Pharma ad spend rebounds — 30% revenue growth in Q3',
      'Network effect moat deepens as 80% of physicians onboard',
      'Free cash flow margin at 40% best-in-class for SaaS',
    ],
    trendingReasonsKo: [
      'AI 임상 노트 도구, 의사 100만 명 돌파',
      '제약 광고비 회복 — 3분기 매출 30% 성장',
      '전체 의사의 80% 온보딩으로 네트워크 효과 해자 심화',
      'SaaS 업계 최고 수준 40% 잉여현금흐름 마진',
    ],
    description: 'Doximity is a professional networking platform for physicians. Provides medical tools, telehealth, clinical news, and pharmaceutical marketing solutions.',

  },
  // ── EV & Transportation ────────────────────────────────────────────────────
  {
    ticker: 'LCID', companyName: 'Lucid Group, Inc.',
    sector: 'Consumer Discretionary', industry: 'Electric Vehicles',
    marketCap: 8_200, price: 3.42, changePct: -6.5,
    volume: 42_400_000, avgVolume: 28_200_000,
    factors: { trending: 55, social: 58, news: 50, sentiment: 35, volume: 65, momentum: 30 },
    bull: 32, bear: 52, socialMentions: 22_400, socialSurge: -18, newsCount: 5,
    high52w: 5.52, low52w: 2.48, beta: 1.85, shortFloat: 11.5, rankChange: -5,
    trendingReasons: [
      'Saudi PIF dilution concerns after latest capital raise',
      'Q3 production at 1,550 units — 30% below internal target',
      'Cash runway extends to Q3 2026 but at high dilution cost',
      'Gravity SUV launch review — first real product diversification',
    ],
    trendingReasonsKo: [
      '최근 자본 조달 후 사우디 PIF 희석 우려',
      '3분기 생산량 1,550대 — 내부 목표 30% 하회',
      '현금 런웨이 2026년 3분기까지 연장, 고희석 비용',
      'Gravity SUV 출시 — 첫 실질적 제품 다각화',
    ],
    description: 'Lucid Group designs and manufactures luxury electric vehicles. The Lucid Air holds the longest range of any EV on the market. Majority owned by Saudi Arabia\'s PIF.',

  },
  {
    ticker: 'BLNK', companyName: 'Blink Charging Co.',
    sector: 'Industrials', industry: 'EV Charging',
    marketCap: 420, price: 4.85, changePct: 14.2,
    volume: 18_200_000, avgVolume: 4_200_000,
    factors: { trending: 68, social: 72, news: 62, sentiment: 58, volume: 88, momentum: 82 },
    bull: 52, bear: 32, socialMentions: 8_200, socialSurge: 88, newsCount: 4,
    high52w: 8.52, low52w: 2.48, beta: 2.45, shortFloat: 14.5, rankChange: 6,
    trendingReasons: [
      'DOE $200M EV charging infrastructure grant awarded',
      'Network doubles to 100,000 charging ports milestone',
      'Utilization rates improve 22% as EV adoption grows',
      'High short interest creates volatile trading conditions',
    ],
    trendingReasonsKo: [
      '미 에너지부 2억 달러 EV 충전 인프라 지원금 수주',
      '네트워크 10만 충전 포트 달성으로 2배 성장',
      'EV 보급 확대로 이용률 22% 개선',
      '높은 공매도 비율로 변동성 거래 환경 형성',
    ],
    description: 'Blink Charging provides EV charging equipment and network services across the US and internationally. Owns and operates charging stations in parking facilities and retail locations.',

  },
  // ── Semiconductors / Hardware ──────────────────────────────────────────────
  {
    ticker: 'SMTC', companyName: 'Semtech Corporation',
    sector: 'Technology', industry: 'Semiconductors',
    marketCap: 4_200, price: 26.85, changePct: 8.5,
    volume: 8_200_000, avgVolume: 3_200_000,
    factors: { trending: 68, social: 64, news: 62, sentiment: 65, volume: 76, momentum: 72 },
    bull: 58, bear: 24, socialMentions: 6_200, socialSurge: 52, newsCount: 4,
    high52w: 32.48, low52w: 15.48, beta: 1.95, shortFloat: 6.5, rankChange: 3,
    trendingReasons: [
      'LoRa IoT technology seeing AI-edge adoption surge',
      'Sierra Wireless integration synergies realized',
      'Data center optical interconnect design wins with hyperscalers',
      'Gross margins recover to 55% after Sierra dilution',
    ],
    trendingReasonsKo: [
      'LoRa IoT 기술, AI 엣지 도입 급증',
      'Sierra Wireless 통합 시너지 실현',
      '하이퍼스케일러와 데이터센터 광학 인터커넥트 설계 채택',
      'Sierra 희석 이후 매출총이익률 55%로 회복',
    ],
    description: 'Semtech designs and markets analog and mixed-signal semiconductors and algorithms for IoT (LoRa), data centers, and broadband communications.',

  },
  {
    ticker: 'AEHR', companyName: 'Aehr Test Systems',
    sector: 'Technology', industry: 'Semiconductor Testing',
    marketCap: 580, price: 12.85, changePct: -4.5,
    volume: 4_200_000, avgVolume: 2_200_000,
    factors: { trending: 52, social: 48, news: 45, sentiment: 42, volume: 52, momentum: 38 },
    bull: 40, bear: 38, socialMentions: 4_200, socialSurge: -15, newsCount: 3,
    high52w: 32.52, low52w: 8.48, beta: 2.45, shortFloat: 14.2, rankChange: -4,
    trendingReasons: [
      'EV silicon carbide order delays weigh on revenue outlook',
      'Customer concentration risk with top-3 accounts',
      'Wafer level burn-in market expanding but slowly',
      'Management buyback signal provides some support',
    ],
    trendingReasonsKo: [
      'EV 실리콘 카바이드 주문 지연으로 매출 전망 악화',
      '상위 3개 고객 집중도 리스크',
      '웨이퍼 레벨 번인 시장 성장 중이나 속도 느림',
      '경영진 자사주 매입 시그널이 일부 지지',
    ],
    description: 'Aehr Test Systems provides semiconductor test and reliability qualification equipment, primarily for silicon carbide (SiC) power devices used in EVs.',

  },
  // ── Diversified Large Cap (filling sector filters) ─────────────────────────
  {
    ticker: 'SHOP', companyName: 'Shopify Inc.',
    sector: 'Technology', industry: 'E-Commerce Software',
    marketCap: 98_400, price: 78.85, changePct: 7.5,
    volume: 8_200_000, avgVolume: 5_800_000,
    factors: { trending: 78, social: 74, news: 76, sentiment: 78, volume: 78, momentum: 80 },
    bull: 70, bear: 16, socialMentions: 22_400, socialSurge: 52, newsCount: 7,
    high52w: 98.52, low52w: 52.48, pe: 72.5, beta: 1.45, shortFloat: 2.8, rankChange: 3,
    trendingReasons: [
      'GMV growth reaccelerates to 24% as merchants adopt AI tools',
      'B2B commerce expansion into enterprise clients',
      'Shopify Payments now 59% of GMV — attached revenue growing',
      'Off-platform logistics (Shopify Fulfillment) scaling',
    ],
    trendingReasonsKo: [
      '상인의 AI 도구 채택으로 GMV 성장률 24%로 재가속',
      '기업 고객 대상 B2B 커머스 확장',
      '쇼피파이 페이먼츠가 GMV의 59% 점유 — 연동 매출 성장',
      '쇼피파이 풀필먼트 오프플랫폼 물류 확장',
    ],
    description: 'Shopify provides an e-commerce platform for merchants of all sizes. Also offers payments, capital, shipping, and fulfillment services.',

  },
  {
    ticker: 'TTD', companyName: 'The Trade Desk, Inc.',
    sector: 'Technology', industry: 'Programmatic Advertising',
    marketCap: 28_400, price: 88.85, changePct: 9.5,
    volume: 4_200_000, avgVolume: 2_800_000,
    factors: { trending: 74, social: 68, news: 72, sentiment: 78, volume: 76, momentum: 78 },
    bull: 68, bear: 18, socialMentions: 8_200, socialSurge: 62, newsCount: 5,
    high52w: 118.48, low52w: 52.52, pe: 68.5, beta: 1.55, shortFloat: 3.2, rankChange: 3,
    trendingReasons: [
      'Kokai AI platform drives 35% CPM efficiency gains',
      'CTV connected-TV advertising share reaches 40% of revenue',
      'Retail media partnerships with Walmart and Target announced',
      'OpenPath supply-side platform scaling to 1T+ weekly events',
    ],
    trendingReasonsKo: [
      'Kokai AI 플랫폼으로 CPM 효율 35% 개선',
      'CTV 커넥티드TV 광고 점유율 매출의 40% 달성',
      '월마트·타겟과 리테일 미디어 파트너십 발표',
      'OpenPath 공급측 플랫폼 주당 1조+ 이벤트 처리로 확장',
    ],
    description: 'The Trade Desk is an independent programmatic advertising technology platform used by advertising agencies and brands to purchase digital ad inventory.',

  },
  {
    ticker: 'DKNG', companyName: 'DraftKings Inc.',
    sector: 'Consumer Discretionary', industry: 'Online Sports Betting',
    marketCap: 14_200, price: 38.85, changePct: 7.2,
    volume: 8_200_000, avgVolume: 5_200_000,
    factors: { trending: 72, social: 76, news: 68, sentiment: 70, volume: 76, momentum: 74 },
    bull: 62, bear: 22, socialMentions: 18_400, socialSurge: 55, newsCount: 5,
    high52w: 48.52, low52w: 28.52, beta: 2.15, shortFloat: 5.2, rankChange: 2,
    trendingReasons: [
      'NFL season drives record handle — up 40% year-over-year',
      'Structural hold rate improvement to 11% lifts margins',
      'New state legalizations add 2 major markets in Q4',
      'Profitable quarter achieved in flagship US market',
    ],
    trendingReasonsKo: [
      'NFL 시즌으로 베팅 규모 전년比 40% 증가 사상 최고',
      '구조적 홀드율 11%로 개선, 마진 상승',
      '4분기 신규 주 합법화로 주요 시장 2개 추가',
      '미국 주력 시장에서 분기 흑자 달성',
    ],
    description: 'DraftKings is a digital sports entertainment and gaming company offering online sports betting, daily fantasy sports, and iGaming products.',

  },
  {
    ticker: 'SPOT', companyName: 'Spotify Technology S.A.',
    sector: 'Communication Services', industry: 'Music Streaming',
    marketCap: 72_400, price: 350.85, changePct: 5.2,
    volume: 2_200_000, avgVolume: 1_800_000,
    factors: { trending: 68, social: 64, news: 70, sentiment: 75, volume: 68, momentum: 72 },
    bull: 68, bear: 16, socialMentions: 12_200, socialSurge: 35, newsCount: 5,
    high52w: 398.52, low52w: 198.48, pe: 68.5, beta: 1.25, shortFloat: 2.8, rankChange: 2,
    trendingReasons: [
      'First full year profitable — operating leverage kicking in',
      'MAU reaches 640M — market expanding beyond music',
      'Podcast and audiobooks diversification reduces music royalty risk',
      'Price increases absorbed — churn below expectations',
    ],
    trendingReasonsKo: [
      '첫 연간 흑자 달성 — 영업 레버리지 효과 발현',
      'MAU 6억4천만 명 — 음악 외 시장으로 확장',
      '팟캐스트·오디오북 다각화로 음악 로열티 리스크 감소',
      '가격 인상 흡수 완료 — 이탈률 기대 이하',
    ],
    description: 'Spotify is the world\'s largest music streaming platform, with 640M monthly active users across 180+ countries. Also a major podcast and audiobook platform.',

  },
  {
    ticker: 'UBER', companyName: 'Uber Technologies, Inc.',
    sector: 'Technology', industry: 'Ride-Hailing',
    marketCap: 158_400, price: 72.85, changePct: 4.5,
    volume: 14_200_000, avgVolume: 10_200_000,
    factors: { trending: 70, social: 68, news: 72, sentiment: 78, volume: 70, momentum: 72 },
    bull: 72, bear: 14, socialMentions: 22_400, socialSurge: 28, newsCount: 7,
    high52w: 88.52, low52w: 58.52, pe: 38.5, beta: 1.15, shortFloat: 1.8, rankChange: 1,
    trendingReasons: [
      'Waymo partnership launches robotaxi rides in Austin',
      'Gross bookings reach $42B quarterly — 16% growth',
      'Freight division returns to profitability',
      'S&P 500 index rebalancing inflows expected',
    ],
    trendingReasonsKo: [
      '웨이모 파트너십으로 오스틴에서 로보택시 서비스 런칭',
      '분기 총 예약 420억 달러 — 16% 성장',
      '화물 사업부 수익성 회복',
      'S&P 500 지수 리밸런싱 자금 유입 예상',
    ],
    description: 'Uber operates the world\'s largest ride-hailing platform, as well as food delivery (Uber Eats) and freight logistics. Expanding into robotaxi services via partnerships.',

  },
  {
    ticker: 'ABNB', companyName: 'Airbnb, Inc.',
    sector: 'Consumer Discretionary', industry: 'Travel / Accommodation',
    marketCap: 88_400, price: 138.85, changePct: 4.2,
    volume: 4_200_000, avgVolume: 3_400_000,
    factors: { trending: 65, social: 62, news: 68, sentiment: 75, volume: 62, momentum: 65 },
    bull: 65, bear: 18, socialMentions: 14_200, socialSurge: 22, newsCount: 5,
    high52w: 158.52, low52w: 108.52, pe: 18.5, beta: 1.25, shortFloat: 2.2, rankChange: 1,
    trendingReasons: [
      'Rooms category launches — long-term stay for professionals',
      'International markets reach 50% of revenue for first time',
      'Host co-hosting feature drives 20% more supply',
      'Revenue per available night reaches record $248',
    ],
    trendingReasonsKo: [
      '룸 카테고리 런칭 — 전문직 장기 체류 상품',
      '해외 시장이 처음으로 매출의 50% 차지',
      '호스트 공동 호스팅 기능으로 공급량 20% 증가',
      '이용 가능 숙박당 매출 사상 최고 248달러',
    ],
    description: 'Airbnb operates a two-sided marketplace for short-term and long-term home rentals and experiences. 4M+ hosts in 220+ countries.',

  },
  {
    ticker: 'LYFT', companyName: 'Lyft, Inc.',
    sector: 'Technology', industry: 'Ride-Hailing',
    marketCap: 7_200, price: 16.85, changePct: 8.5,
    volume: 14_200_000, avgVolume: 7_200_000,
    factors: { trending: 68, social: 70, news: 64, sentiment: 65, volume: 78, momentum: 72 },
    bull: 58, bear: 28, socialMentions: 14_200, socialSurge: 55, newsCount: 4,
    high52w: 22.52, low52w: 9.52, pe: 22.5, beta: 2.15, shortFloat: 7.2, rankChange: 3,
    trendingReasons: [
      'Cost structure improvement — profitability sustained for 3 quarters',
      'Waymo partnership announced for autonomous integration',
      'Price-to-earnings discount to Uber closes on operational metrics',
      'Expansion of high-margin airport product',
    ],
    trendingReasonsKo: [
      '비용 구조 개선 — 3분기 연속 수익성 유지',
      '자율주행 통합을 위한 웨이모 파트너십 발표',
      '운영 지표 개선으로 우버 대비 P/E 할인 좁혀짐',
      '고마진 공항 서비스 확장',
    ],
    description: 'Lyft is a ride-hailing platform operating in the US and Canada. Focuses on profitability through cost controls and premium product tiers.',

  },
  // ── More biotech / specialty ───────────────────────────────────────────────
  {
    ticker: 'MDGL', companyName: 'Madrigal Pharmaceuticals, Inc.',
    sector: 'Health Care', industry: 'NASH Treatment',
    marketCap: 5_400, price: 345.85, changePct: 12.5,
    volume: 1_200_000, avgVolume: 580_000,
    factors: { trending: 78, social: 68, news: 80, sentiment: 82, volume: 88, momentum: 86 },
    bull: 74, bear: 14, socialMentions: 6_200, socialSurge: 88, newsCount: 5,
    high52w: 412.52, low52w: 198.52, beta: 1.45, shortFloat: 6.5, rankChange: 5,
    trendingReasons: [
      'Rezdiffra (resmetirom) NASH approval drives commercial launch',
      'Q3 prescriptions 38% ahead of street estimates',
      'Only FDA-approved treatment for metabolic NASH',
      'Global rights retained — peak sales estimates raised to $5B',
    ],
    trendingReasonsKo: [
      'Rezdiffra (레스메티롬) NASH 승인 후 상업 런칭',
      '3분기 처방 건수 컨센서스 38% 상회',
      '대사성 NASH 유일 FDA 승인 치료제',
      '전세계 판권 보유 — 최대 매출 50억 달러로 상향',
    ],
    description: 'Madrigal Pharmaceuticals developed Rezdiffra (resmetirom), the first FDA-approved treatment for MASH (metabolic dysfunction-associated steatohepatitis), a serious liver disease.',

  },
  {
    ticker: 'CRSP', companyName: 'CRISPR Therapeutics AG',
    sector: 'Health Care', industry: 'Gene Editing',
    marketCap: 4_800, price: 52.85, changePct: -3.5,
    volume: 2_200_000, avgVolume: 1_800_000,
    factors: { trending: 60, social: 58, news: 65, sentiment: 55, volume: 58, momentum: 48 },
    bull: 50, bear: 32, socialMentions: 8_200, socialSurge: 12, newsCount: 4,
    high52w: 82.52, low52w: 42.48, beta: 1.85, shortFloat: 5.8, rankChange: -3,
    trendingReasons: [
      'Casgevy (exa-cel) real-world data shows 100% sickle cell remission',
      'Revenue recognition uncertainty from milestone structure',
      'Next-gen in-vivo CRISPR programs entering IND stage',
      'Vertex Pharmaceuticals partnership manages commercialization risk',
    ],
    trendingReasonsKo: [
      'Casgevy 실제 임상 데이터, 겸상적혈구 100% 완화 확인',
      '마일스톤 구조 기반 수익 인식 불확실성',
      '차세대 생체 내 CRISPR 프로그램 IND 단계 진입',
      '버텍스 파마슈티컬스 파트너십으로 상업화 리스크 관리',
    ],
    description: 'CRISPR Therapeutics develops gene-editing therapies using CRISPR-Cas9 technology. Co-developed Casgevy, the first approved CRISPR therapy, with Vertex for sickle cell disease and beta-thalassemia.',

  },
  // ── More AI / Autonomous ───────────────────────────────────────────────────
  {
    ticker: 'PONY', companyName: 'Pony.ai, Inc.',
    sector: 'Technology', industry: 'Autonomous Vehicles',
    marketCap: 4_800, price: 16.85, changePct: 14.5,
    volume: 8_200_000, avgVolume: 2_200_000,
    factors: { trending: 78, social: 74, news: 72, sentiment: 72, volume: 90, momentum: 88 },
    bull: 62, bear: 24, socialMentions: 12_200, socialSurge: 98, newsCount: 5,
    high52w: 22.52, low52w: 8.52, beta: 2.55, shortFloat: 8.5, rankChange: 6,
    trendingReasons: [
      'First autonomous trucking license in China approved',
      'Toyota JV expands to cover full AV stack integration',
      'Robotaxi commercial permits in 4 Chinese megacities',
      'IPO proceeds fund 2025 US market entry preparation',
    ],
    trendingReasonsKo: [
      '중국 최초 자율주행 트럭 허가 취득',
      '토요타 합작법인, 전체 AV 스택 통합으로 확장',
      '중국 4대 도시에서 로보택시 상업 허가 취득',
      'IPO 자금으로 2025년 미국 시장 진출 준비',
    ],
    description: 'Pony.ai develops autonomous driving technology including L4 robotaxi and autonomous trucking platforms. Operates in China and is expanding globally.',

  },
  {
    ticker: 'GRAB', companyName: 'Grab Holdings Limited',
    sector: 'Consumer Discretionary', industry: 'Super App',
    marketCap: 14_400, price: 3.85, changePct: 6.5,
    volume: 28_200_000, avgVolume: 18_200_000,
    factors: { trending: 62, social: 58, news: 60, sentiment: 65, volume: 65, momentum: 62 },
    bull: 58, bear: 24, socialMentions: 8_200, socialSurge: 28, newsCount: 4,
    high52w: 4.52, low52w: 2.48, beta: 1.45, shortFloat: 2.8, rankChange: 2,
    trendingReasons: [
      'First quarterly profit in company history',
      'SEA ride-hailing market share stable at 58%',
      'Financial services (GrabFin) GMV up 45% year-over-year',
      'AI-powered dynamic pricing drives 15% delivery margin',
    ],
    trendingReasonsKo: [
      '회사 역사상 첫 분기 흑자 달성',
      'SEA 차량 공유 시장 점유율 58% 안정 유지',
      '금융 서비스(GrabFin) GMV 전년比 45% 성장',
      'AI 기반 다이나믹 프라이싱으로 배달 마진 15% 확보',
    ],
    description: 'Grab is Southeast Asia\'s leading super app providing ride-hailing, food delivery, grocery, and financial services across 8 countries.',

  },
  // ── Micro-cap speculative ──────────────────────────────────────────────────
  {
    ticker: 'HOLO', companyName: 'MicroCloud Hologram Inc.',
    sector: 'Technology', industry: 'Holographic Technology',
    marketCap: 185, price: 3.42, changePct: 42.5,
    volume: 48_200_000, avgVolume: 4_200_000,
    factors: { trending: 86, social: 84, news: 68, sentiment: 55, volume: 98, momentum: 96 },
    bull: 48, bear: 38, socialMentions: 8_200, socialSurge: 285, newsCount: 3,
    high52w: 6.52, low52w: 0.85, beta: 3.85, shortFloat: 18.5, rankChange: 15,
    trendingReasons: [
      'AI + holographic display partnership with undisclosed OEM',
      'Social media viral: comparison to Apple Vision Pro at 1/100th cost',
      'Reverse split speculation driving extreme volatility',
      'Low float (4M shares) amplifies every price move',
    ],
    trendingReasonsKo: [
      '미공개 OEM과 AI+홀로그래픽 디스플레이 파트너십',
      '소셜 미디어 바이럴: 애플 비전 프로의 1/100 가격 비교',
      '역분할 투기로 극단적 변동성 유발',
      '낮은 유동주식(400만 주)으로 모든 가격 변동 증폭',
    ],
    description: 'MicroCloud Hologram provides cloud-based holographic technology services primarily to Chinese enterprise clients. Micro-cap, highly speculative.',

  },
  {
    ticker: 'GFAI', companyName: 'Guardforce AI Co., Limited',
    sector: 'Technology', industry: 'AI Security Robotics',
    marketCap: 92, price: 1.85, changePct: 38.5,
    volume: 22_400_000, avgVolume: 2_200_000,
    factors: { trending: 80, social: 76, news: 60, sentiment: 50, volume: 96, momentum: 94 },
    bull: 42, bear: 42, socialMentions: 4_200, socialSurge: 242, newsCount: 3,
    high52w: 3.52, low52w: 0.42, beta: 3.45, shortFloat: 22.5, rankChange: 18,
    trendingReasons: [
      'AI security robot contract in Saudi Arabia announced',
      'Volume surge 10x average — suspected coordinated buying',
      'High short float (22.5%) creates volatile squeeze conditions',
      'Micro-cap with <$100M market cap amplifies small inflows',
    ],
    trendingReasonsKo: [
      '사우디아라비아 AI 보안 로봇 계약 발표',
      '거래량 평균 10배 급증 — 매수세 집중 의심',
      '높은 공매도 비율(22.5%)로 변동성 스퀴즈 조건 형성',
      '1억 달러 미만 시총으로 소규모 자금 유입 효과 증폭',
    ],
    description: 'Guardforce AI provides AI-powered security robots and cash-in-transit services. Operates in Thailand, Hong Kong, and expanding to Middle East.',

  },
  {
    ticker: 'NKLA', companyName: 'Nikola Corporation',
    sector: 'Industrials', industry: 'Electric Trucks',
    marketCap: 320, price: 0.82, changePct: 22.5,
    volume: 88_200_000, avgVolume: 18_200_000,
    factors: { trending: 72, social: 76, news: 58, sentiment: 40, volume: 96, momentum: 88 },
    bull: 35, bear: 52, socialMentions: 12_200, socialSurge: 168, newsCount: 4,
    high52w: 2.48, low52w: 0.45, beta: 1.85, shortFloat: 28.5, rankChange: 12,
    trendingReasons: [
      'Hydrogen trucking fleet first commercial deployment with ALDI',
      'Bankruptcy speculation creates extreme volatility',
      'Short squeeze setup: 28.5% float shorted, volume 5x',
      'Reverse merger or acquisition rumors circulating',
    ],
    trendingReasonsKo: [
      'ALDI와 수소 트럭 상업 첫 배치',
      '파산 우려로 극단적 변동성 발생',
      '숏 스퀴즈 조건: 28.5% 공매도, 5배 거래량',
      '역합병 또는 인수 루머 확산',
    ],
    description: 'Nikola develops hydrogen fuel cell and battery electric trucks. Has faced significant challenges including executive misconduct and delayed production timelines.',

  },
  // ── Additional Technology ──────────────────────────────────────────────────
  {
    ticker: 'BILL', companyName: 'BILL Holdings, Inc.',
    sector: 'Technology', industry: 'Financial Automation',
    marketCap: 4_200, price: 54.85, changePct: -7.5,
    volume: 4_200_000, avgVolume: 2_800_000,
    factors: { trending: 55, social: 52, news: 50, sentiment: 45, volume: 60, momentum: 42 },
    bull: 42, bear: 38, socialMentions: 6_200, socialSurge: -18, newsCount: 3,
    high52w: 98.52, low52w: 42.48, pe: 38.5, beta: 1.85, shortFloat: 8.5, rankChange: -5,
    trendingReasons: [
      'SMB customer churn accelerates on macro pressure',
      'TPV growth slows to 12% as spend management stabilizes',
      'Competition from QuickBooks and Ramp intensifies',
      'Guidance cut spooks growth-focused shareholders',
    ],
    trendingReasonsKo: [
      '경기 압박으로 SMB 고객 이탈 가속화',
      '지출 관리 안정화로 TPV 성장률 12%로 둔화',
      '퀵북스·램프와의 경쟁 심화',
      '가이던스 하향으로 성장주 투자자 이탈',
    ],
    description: 'BILL Holdings provides cloud-based financial automation solutions for small and medium businesses, including accounts payable, receivable, and spend management.',

  },
  {
    ticker: 'CACI', companyName: 'CACI International Inc.',
    sector: 'Industrials', industry: 'Defense IT Services',
    marketCap: 9_200, price: 412.85, changePct: 4.5,
    volume: 420_000, avgVolume: 280_000,
    factors: { trending: 62, social: 55, news: 60, sentiment: 72, volume: 65, momentum: 65 },
    bull: 65, bear: 16, socialMentions: 4_200, socialSurge: 28, newsCount: 3,
    high52w: 452.52, low52w: 322.48, pe: 22.5, beta: 0.75, shortFloat: 1.8, rankChange: 1,
    trendingReasons: [
      'DoD AI and cyber mission wins totaling $2.8B in Q3',
      'Backlog grows to $28B — 7-year revenue visibility',
      'CACI ONE platform earns FedRAMP High authorization',
      'Low beta and steady earnings attract defensive buyers',
    ],
    trendingReasonsKo: [
      '3분기 국방부 AI·사이버 미션 수주 합산 28억 달러',
      '백로그 280억 달러 — 7년 매출 가시성 확보',
      'CACI ONE 플랫폼 FedRAMP 최고 등급 인증 획득',
      '낮은 베타와 안정적 이익으로 방어적 매수세 유입',
    ],
    description: 'CACI International provides information technology and professional services to US government agencies, with a focus on defense, intelligence, and national security.',

  },
  {
    ticker: 'U', companyName: 'Unity Software Inc.',
    sector: 'Technology', industry: 'Game Engine',
    marketCap: 6_200, price: 22.85, changePct: -4.5,
    volume: 8_200_000, avgVolume: 5_800_000,
    factors: { trending: 55, social: 58, news: 52, sentiment: 45, volume: 62, momentum: 40 },
    bull: 40, bear: 42, socialMentions: 14_200, socialSurge: -8, newsCount: 4,
    high52w: 42.52, low52w: 14.48, beta: 2.15, shortFloat: 8.8, rankChange: -4,
    trendingReasons: [
      'Runtime fee controversy still weighing on developer sentiment',
      'New CEO John Riccitiello departure — strategic clarity lacking',
      'Gaming industry recovery slower than forecast',
      'Competitive threat from Unreal Engine 5 intensifies',
    ],
    trendingReasonsKo: [
      '런타임 수수료 논란이 개발자 심리에 지속 영향',
      '존 리치티엘로 CEO 퇴임 — 전략 명확성 부족',
      '게임 업계 회복세 예상보다 더딤',
      '언리얼 엔진 5와의 경쟁 위협 심화',
    ],
    description: 'Unity Software provides a real-time 3D development platform used by game developers and creators. Also expanding into digital twins, simulation, and AR/VR.',

  },
  // ── SMID industrial / materials ────────────────────────────────────────────
  {
    ticker: 'ARRY', companyName: 'Array Technologies, Inc.',
    sector: 'Industrials', industry: 'Solar Tracking',
    marketCap: 1_800, price: 7.85, changePct: 10.5,
    volume: 8_200_000, avgVolume: 3_200_000,
    factors: { trending: 68, social: 62, news: 64, sentiment: 68, volume: 78, momentum: 74 },
    bull: 60, bear: 24, socialMentions: 6_200, socialSurge: 65, newsCount: 4,
    high52w: 12.52, low52w: 5.48, beta: 2.15, shortFloat: 9.5, rankChange: 4,
    trendingReasons: [
      'Domestic content IRA adder qualification confirmed',
      'Utility-scale backlog grows to 20GW — record visibility',
      'Margin recovery from steel cost normalization',
      'DuraTrack product cycle upgrade drives ASP increase',
    ],
    trendingReasonsKo: [
      'IRA 국내 생산 추가 혜택 자격 확인',
      '유틸리티 규모 백로그 20GW 사상 최고 가시성',
      '철강 비용 정상화로 마진 회복',
      'DuraTrack 제품 사이클 업그레이드로 평균판매단가 상승',
    ],
    description: 'Array Technologies manufactures solar tracking systems that improve energy output of utility-scale solar installations by following the sun throughout the day.',

  },
  {
    ticker: 'MP', companyName: 'MP Materials Corp.',
    sector: 'Materials', industry: 'Rare Earth Mining',
    marketCap: 2_800, price: 14.85, changePct: 12.5,
    volume: 4_200_000, avgVolume: 2_200_000,
    factors: { trending: 72, social: 68, news: 70, sentiment: 72, volume: 78, momentum: 76 },
    bull: 65, bear: 20, socialMentions: 8_200, socialSurge: 82, newsCount: 4,
    high52w: 22.52, low52w: 8.48, beta: 1.85, shortFloat: 8.2, rankChange: 4,
    trendingReasons: [
      'China rare earth export restrictions drive supply security premium',
      'GM magnetics deal enters Phase 2 full-scale production',
      'Mountain Pass mine produces first refined neodymium',
      'Defense Department designation as critical supply partner',
    ],
    trendingReasonsKo: [
      '중국 희토류 수출 제한으로 공급 안보 프리미엄 상승',
      'GM 자석 계약 2단계 전면 생산 진입',
      '마운틴 패스 광산, 첫 정제 네오디뮴 생산',
      '국방부 핵심 공급 파트너 지정',
    ],
    description: 'MP Materials operates Mountain Pass, the only rare earth mining and processing facility in the US. Critical supplier for EV motors, wind turbines, and defense systems.',

  },
  // ── More diverse sector fillers ────────────────────────────────────────────
  {
    ticker: 'NVAX', companyName: 'Novavax, Inc.',
    sector: 'Health Care', industry: 'Vaccines',
    marketCap: 1_400, price: 10.85, changePct: -9.5,
    volume: 8_200_000, avgVolume: 4_200_000,
    factors: { trending: 50, social: 52, news: 48, sentiment: 38, volume: 60, momentum: 32 },
    bull: 35, bear: 48, socialMentions: 6_200, socialSurge: -22, newsCount: 3,
    high52w: 22.52, low52w: 5.52, beta: 2.25, shortFloat: 18.5, rankChange: -8,
    trendingReasons: [
      'COVID vaccine revenue continues secular decline',
      'Sanofi partnership milestone payments uncertain',
      'RSV vaccine launch faces crowded market competition',
      'Going-concern language in latest 10-K filing noted',
    ],
    trendingReasonsKo: [
      'COVID 백신 매출 지속 감소 추세',
      '사노피 파트너십 마일스톤 지급 불확실',
      'RSV 백신 출시, 경쟁이 치열한 시장 직면',
      '최근 10-K 공시에서 계속기업 문구 주목',
    ],
    description: 'Novavax is a biotechnology company focused on developing and commercializing protein-based vaccines for COVID-19 and respiratory diseases.',

  },
  {
    ticker: 'HUT', companyName: 'Hut 8 Corp.',
    sector: 'Technology', industry: 'Bitcoin Mining',
    marketCap: 2_400, price: 22.85, changePct: 16.5,
    volume: 14_200_000, avgVolume: 4_800_000,
    factors: { trending: 78, social: 76, news: 68, sentiment: 68, volume: 88, momentum: 86 },
    bull: 60, bear: 28, socialMentions: 8_200, socialSurge: 105, newsCount: 4,
    high52w: 28.52, low52w: 8.52, beta: 3.25, shortFloat: 10.5, rankChange: 5,
    trendingReasons: [
      'ASIC mining fleet upgrade to S21 Pro increases efficiency 30%',
      'US Bitcoin Corp merger creates largest publicly traded miner',
      'AI compute infrastructure deployment at Texas site begins',
      'BTC self-mining cost below $25K per coin after halving',
    ],
    trendingReasonsKo: [
      'ASIC 마이닝 장비 S21 Pro로 업그레이드, 효율 30% 향상',
      'US Bitcoin Corp 합병으로 상장 최대 채굴업체 탄생',
      '텍사스 시설에서 AI 컴퓨팅 인프라 배포 시작',
      '반감기 이후 BTC 자체 채굴 비용 코인당 2만5천 달러 이하',
    ],
    description: 'Hut 8 Corp is a digital asset mining company with operations in Canada and the US. Expanding into AI and high-performance computing infrastructure.',

  },
  {
    ticker: 'SMR', companyName: 'NuScale Power Corporation',
    sector: 'Utilities', industry: 'Small Modular Reactor',
    marketCap: 1_100, price: 10.85, changePct: 14.5,
    volume: 14_200_000, avgVolume: 4_200_000,
    factors: { trending: 74, social: 70, news: 72, sentiment: 68, volume: 88, momentum: 82 },
    bull: 58, bear: 28, socialMentions: 8_200, socialSurge: 88, newsCount: 4,
    high52w: 14.52, low52w: 2.52, beta: 2.85, shortFloat: 12.5, rankChange: 6,
    trendingReasons: [
      'First SMR design certified by NRC — regulatory milestone',
      'AI data center partnership for 2030 power delivery',
      'DOE $1.4B grant awarded for US deployment',
      'Carbon-free 24/7 power supply attracts hyperscaler interest',
    ],
    trendingReasonsKo: [
      'NRC 최초 SMR 설계 인증 — 규제 마일스톤 달성',
      '2030년 전력 공급을 위한 AI 데이터센터 파트너십',
      '미국 배치를 위한 에너지부 14억 달러 지원금 수주',
      '연중무휴 무탄소 전력으로 하이퍼스케일러 관심',
    ],
    description: 'NuScale Power developed the first small modular reactor (SMR) design to receive NRC certification. Targeting data center and grid decarbonization applications.',

  },
  {
    ticker: 'ENPH', companyName: 'Enphase Energy, Inc.',
    sector: 'Energy', industry: 'Solar Microinverters',
    marketCap: 9_400, price: 82.85, changePct: -5.5,
    volume: 4_200_000, avgVolume: 3_800_000,
    factors: { trending: 55, social: 55, news: 52, sentiment: 45, volume: 58, momentum: 38 },
    bull: 42, bear: 40, socialMentions: 8_200, socialSurge: -15, newsCount: 4,
    high52w: 152.52, low52w: 72.48, pe: 22.5, beta: 1.85, shortFloat: 8.8, rankChange: -5,
    trendingReasons: [
      'European solar demand disappointing for second straight quarter',
      'US residential solar installations down 22% industry-wide',
      'Battery storage attach rate improving to offset panel headwinds',
      'Competition from SolarEdge and new Chinese entrants',
    ],
    trendingReasonsKo: [
      '유럽 태양광 수요 2분기 연속 실망스러운 결과',
      '미국 주거용 태양광 설치량 업계 전체 22% 감소',
      '배터리 저장 부가율 개선으로 패널 역풍 일부 상쇄',
      '솔라엣지 및 신규 중국 업체와의 경쟁 심화',
    ],
    description: 'Enphase Energy designs and manufactures microinverter systems for solar energy generation and battery storage for residential and small commercial customers.',

  },
  {
    ticker: 'SANA', companyName: 'Sana Biotechnology, Inc.',
    sector: 'Health Care', industry: 'Gene Therapy',
    marketCap: 680, price: 3.85, changePct: 18.5,
    volume: 8_200_000, avgVolume: 2_400_000,
    factors: { trending: 74, social: 68, news: 68, sentiment: 62, volume: 88, momentum: 84 },
    bull: 55, bear: 30, socialMentions: 4_200, socialSurge: 112, newsCount: 3,
    high52w: 5.52, low52w: 1.85, beta: 2.45, shortFloat: 14.5, rankChange: 7,
    trendingReasons: [
      'Hypoimmune T-cell therapy Phase 1 shows complete remission in T1D',
      'Ex vivo SC291 CAR T cell for AML shows 80% remission in 10 patients',
      'Bill Gates-backed platform could eliminate autoimmune diseases',
      'Low float (176M shares) amplifies volatile price action',
    ],
    trendingReasonsKo: [
      '저면역 T세포 치료제 1상에서 1형 당뇨 완전 관해 확인',
      '체외 SC291 CAR T 세포, AML 환자 10명 중 80% 관해',
      '빌 게이츠 투자 플랫폼, 자가면역 질환 근절 가능성',
      '낮은 유동주식(1억7,600만 주)으로 변동성 가격 증폭',
    ],
    description: 'Sana Biotechnology engineers cells as medicines using gene editing to treat cancers, autoimmune diseases, and diabetes. Backed by prominent biotech investors.',

  },
  {
    ticker: 'RXST', companyName: 'RxSight, Inc.',
    sector: 'Health Care', industry: 'Ophthalmology Devices',
    marketCap: 1_400, price: 28.85, changePct: 15.5,
    volume: 2_200_000, avgVolume: 680_000,
    factors: { trending: 72, social: 64, news: 70, sentiment: 76, volume: 90, momentum: 86 },
    bull: 68, bear: 16, socialMentions: 4_200, socialSurge: 85, newsCount: 3,
    high52w: 38.52, low52w: 16.52, beta: 1.85, shortFloat: 10.2, rankChange: 6,
    trendingReasons: [
      'Light Adjustable Lens (LAL) market share reaches 12% of premium IOL',
      'Surgeon adoption doubles in 18 months to 1,200+ trained doctors',
      'International expansion begins with CE mark in Germany',
      'High short interest (10.2%) despite strong fundamentals',
    ],
    trendingReasonsKo: [
      '광조절 인공수정체(LAL), 프리미엄 IOL 시장 점유율 12% 달성',
      '훈련된 안과 의사 1,200명 이상으로 18개월 만에 2배 증가',
      '독일 CE 마크로 국제 확장 시작',
      '강력한 펀더멘탈에도 높은 공매도 비율 10.2%',
    ],
    description: 'RxSight develops the Light Adjustable Lens, a premium intraocular lens that can be precisely adjusted with UV light after cataract surgery.',

  },
  {
    ticker: 'IREN', companyName: 'Iris Energy Limited',
    sector: 'Technology', industry: 'Bitcoin Mining / AI Compute',
    marketCap: 1_600, price: 10.85, changePct: 20.5,
    volume: 14_200_000, avgVolume: 4_200_000,
    factors: { trending: 78, social: 74, news: 68, sentiment: 68, volume: 90, momentum: 90 },
    bull: 62, bear: 26, socialMentions: 8_200, socialSurge: 145, newsCount: 4,
    high52w: 14.52, low52w: 4.52, beta: 3.15, shortFloat: 11.5, rankChange: 8,
    trendingReasons: [
      'AI GPU compute pivot: 50% of capacity shifting to NVIDIA H100s',
      'Renewable energy (hydroelectric) reduces carbon footprint',
      'NVIDIA H100 cluster earns 10x Bitcoin mining margins',
      'Colocation data center expansion for AI inference workloads',
    ],
    trendingReasonsKo: [
      'AI GPU 컴퓨팅 피봇: 50% 용량을 NVIDIA H100으로 전환',
      '재생에너지(수력) 활용으로 탄소 발자국 감소',
      'NVIDIA H100 클러스터, 비트코인 채굴 대비 10배 마진',
      'AI 추론 워크로드를 위한 코로케이션 데이터센터 확장',
    ],
    description: 'Iris Energy is a Bitcoin mining and AI compute company that exclusively uses renewable energy. Pivoting significant capacity to NVIDIA GPU-based AI compute services.',

  },
];

// ---------------------------------------------------------------------------
// Build MOCK_STOCKS from both detailed and compact definitions
// ---------------------------------------------------------------------------
function buildStock(
  def: RawDef,
  idx: number,
  tempRank: number,
): Omit<StockData, 'discoveryScore' | 'discoveryFactors' | 'signals'> {
  const trafficScore = computeTrafficScore(def.factors);
  return {
    ticker:      def.ticker,
    companyName: def.companyName,
    sector:      def.sector,
    industry:    def.industry,
    country:     'US',
    exchange:    def.marketCap >= 10_000 ? 'NASDAQ' : 'NYSE',
    marketCap:       def.marketCap,
    marketCapTier:   capTier(def.marketCap),
    price:           def.price,
    priceChange:     Math.round((def.price - def.price / (1 + def.changePct / 100)) * 100) / 100,
    priceChangePct:  def.changePct,
    volume:          def.volume,
    avgVolume:       def.avgVolume,
    relVolume:       Math.round((def.volume / def.avgVolume) * 100) / 100,
    high52w:    def.high52w,
    low52w:     def.low52w,
    pe:         def.pe,
    beta:       def.beta,
    shortFloat: def.shortFloat,
    trafficScore,
    factors:    def.factors,
    sentiment:        deriveSentiment(def.bull, def.bear),
    sentimentBull:    def.bull,
    sentimentBear:    def.bear,
    sentimentNeutral: Math.max(0, 100 - def.bull - def.bear),
    socialMentions:     def.socialMentions,
    socialMentionSurge: def.socialSurge,
    newsCount:  def.newsCount,
    recentNews: def.news.map((n, j) => ({ ...n, id: `${def.ticker}-${j}` })),
    rank:       tempRank,
    rankChange: def.rankChange,
    trendingReasons:    def.trendingReasons,
    trendingReasonsKo:  def.trendingReasonsKo,
    description: def.description,
    intradayData: generateIntraday(def.ticker, def.price, def.changePct),
    candleData:   generateCandles(def.ticker, def.price, def.changePct),
    overallRank:  idx * 3 + 1,
    sectorRank:   Math.ceil((idx + 1) / 4),
  };
}

// Merge detailed + compact into one pool
const ALL_DEFS: RawDef[] = [
  ...RAW,
  ...COMPACT.map(c => ({ ...c, news: autoNews(c) })),
];

// Step 1: Build base stocks sorted by trafficScore for temporary rank
const BASE = ALL_DEFS
  .map((def, i) => {
    const trafficScore = computeTrafficScore(def.factors);
    return { def, i, trafficScore };
  })
  .sort((a, b) => b.trafficScore - a.trafficScore)
  .map(({ def, i }, rank) => buildStock(def, i, rank + 1));

// Step 2: Enrich with discovery fields (now that rank is set)
const MOCK_STOCKS: StockData[] = BASE.map(s => {
  const scoreInput = {
    socialMentionSurge: s.socialMentionSurge,
    relVolume:          s.relVolume,
    newsCount:          s.newsCount,
    marketCap:          s.marketCap,
    marketCapTier:      s.marketCapTier,
    trafficScore:       s.trafficScore,
  };
  return {
    ...s,
    discoveryScore:   computeDiscoveryScore(scoreInput),
    discoveryFactors: computeDiscoveryFactors(scoreInput),
    signals:          computeSignals({
      socialMentionSurge: s.socialMentionSurge,
      relVolume:          s.relVolume,
      newsCount:          s.newsCount,
      priceChangePct:     s.priceChangePct,
      marketCapTier:      s.marketCapTier,
      shortFloat:         s.shortFloat,
    }),
  };
});

// ---------------------------------------------------------------------------
// MockProvider
// ---------------------------------------------------------------------------
export class MockProvider implements StockProvider {
  readonly name = 'mock';

  async getRankings(filters?: Partial<Filters>): Promise<StockData[]> {
    let stocks = [...MOCK_STOCKS];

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

  async getStockDetail(ticker: string): Promise<StockData | null> {
    return MOCK_STOCKS.find(s => s.ticker === ticker) ?? null;
  }

  async searchStocks(query: string) {
    const q = query.toLowerCase();
    return MOCK_STOCKS
      .filter(s => s.ticker.toLowerCase().includes(q) || s.companyName.toLowerCase().includes(q))
      .map(({ ticker, companyName, sector }) => ({ ticker, companyName, sector }));
  }
}
