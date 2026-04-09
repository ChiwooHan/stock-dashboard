import type { DiscoveryFactors, StockSignal, SignalType, MarketCapTier } from '@/types';

export const DISCOVERY_WEIGHTS: Record<keyof DiscoveryFactors, number> = {
  mentionSurge: 0.35,  // social mention surge vs 7d avg
  volumeSurge:  0.25,  // relative volume spike
  newsSurge:    0.20,  // news count surge in 24h
  sizeBonus:    0.15,  // smaller cap = higher discovery potential
  novelty:      0.05,  // inverse of traffic rank (less-watched = more novel)
};

interface ScoreInput {
  socialMentionSurge: number;
  relVolume:          number;
  newsCount:          number;
  marketCap:          number;
  marketCapTier:      MarketCapTier;
  trafficScore:       number;  // used as proxy for "already known" (novelty inverse)
}

export function computeDiscoveryFactors(s: ScoreInput): DiscoveryFactors {
  // mentionSurge: surge of 200% → 100, 50% → 60, 0% → 40, -50% → 0
  const mentionSurge = Math.round(Math.min(100, Math.max(0, (s.socialMentionSurge + 50) / 2.5)));

  // volumeSurge: relVol of 5× → 100, 2× → 25, 1× → 0
  const volumeSurge = Math.round(Math.min(100, Math.max(0, (s.relVolume - 1) * 25)));

  // newsSurge: 20 articles → 100
  const newsSurge = Math.round(Math.min(100, s.newsCount * 5));

  // sizeBonus: micro gets the biggest bonus — discovery is about finding overlooked names
  const sizeBonus = s.marketCapTier === 'micro'  ? 95 :
                    s.marketCapTier === 'small'  ? 75 :
                    s.marketCapTier === 'mid'    ? 45 : 20;

  // novelty: high traffic score means already widely followed
  const novelty = Math.round(Math.max(0, 100 - s.trafficScore));

  return { mentionSurge, volumeSurge, newsSurge, sizeBonus, novelty };
}

export function computeDiscoveryScore(s: ScoreInput): number {
  const f = computeDiscoveryFactors(s);
  const raw = (
    f.mentionSurge * DISCOVERY_WEIGHTS.mentionSurge +
    f.volumeSurge  * DISCOVERY_WEIGHTS.volumeSurge  +
    f.newsSurge    * DISCOVERY_WEIGHTS.newsSurge    +
    f.sizeBonus    * DISCOVERY_WEIGHTS.sizeBonus    +
    f.novelty      * DISCOVERY_WEIGHTS.novelty
  );

  // Penalize mega caps — these are already on everyone's radar
  const penalty = s.marketCap >= 1_000_000 ? 20 :
                  s.marketCap >= 500_000   ? 12 :
                  s.marketCap >= 100_000   ? 5  : 0;

  return Math.round(Math.min(100, Math.max(0, raw - penalty)) * 10) / 10;
}

// ---------------------------------------------------------------------------
// Signal detection
// ---------------------------------------------------------------------------
interface SignalInput {
  socialMentionSurge: number;
  relVolume:          number;
  newsCount:          number;
  priceChangePct:     number;
  marketCapTier:      MarketCapTier;
  shortFloat?:        number;
}

const SIGNAL_DEFS: {
  type:    SignalType;
  labelKo: string;
  labelEn: string;
  test:    (s: SignalInput) => boolean;
}[] = [
  {
    type: 'newSpike', labelKo: '신규 급등 관심', labelEn: 'New Spike',
    test: s => s.socialMentionSurge >= 100,
  },
  {
    type: 'volumeSpike', labelKo: '거래량 급증', labelEn: 'Volume Spike',
    test: s => s.relVolume >= 3,
  },
  {
    type: 'newsFlood', labelKo: '뉴스 과부하', labelEn: 'News Flood',
    test: s => s.newsCount >= 15,
  },
  {
    type: 'smallCapAttention', labelKo: '소형주 주목', labelEn: 'Small Cap Alert',
    test: s => (s.marketCapTier === 'micro' || s.marketCapTier === 'small') && s.socialMentionSurge >= 50,
  },
  {
    type: 'shortSqueeze', labelKo: '공매도 스퀴즈', labelEn: 'Short Squeeze',
    test: s => !!(s.shortFloat && s.shortFloat >= 10 && s.relVolume >= 2),
  },
  {
    type: 'momentumBreak', labelKo: '모멘텀 돌파', labelEn: 'Momentum Break',
    test: s => Math.abs(s.priceChangePct) >= 8,
  },
];

export function computeSignals(s: SignalInput): StockSignal[] {
  return SIGNAL_DEFS
    .filter(d => d.test(s))
    .map(({ type, labelKo, labelEn }) => ({ type, labelKo, labelEn }))
    .slice(0, 3);
}

export function discoveryScoreTextColor(score: number): string {
  if (score >= 80) return 'text-violet-400';
  if (score >= 65) return 'text-sky-400';
  if (score >= 50) return 'text-cyan-400';
  return 'text-slate-500';
}

export function discoveryScoreLabel(score: number): string {
  if (score >= 85) return '매우 높음';
  if (score >= 70) return '높음';
  if (score >= 55) return '보통';
  if (score >= 40) return '낮음';
  return '최소';
}
