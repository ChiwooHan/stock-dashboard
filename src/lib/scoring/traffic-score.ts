import type { TrafficFactors } from '@/types';

/**
 * Traffic Score weights — edit these values to change how the composite score is calculated.
 * All weights must sum to 1.0.
 */
export const SCORE_WEIGHTS: Record<keyof TrafficFactors, number> = {
  trending:  0.20,  // position on trending / most-active lists
  social:    0.25,  // social mention volume surge (highest weight — crowd signal)
  news:      0.15,  // news article volume in last 24h
  sentiment: 0.10,  // bull/bear sentiment skew
  volume:    0.15,  // relative volume vs 20-day average
  momentum:  0.15,  // short-term price momentum
};

export function computeTrafficScore(factors: TrafficFactors): number {
  const raw = (Object.keys(SCORE_WEIGHTS) as (keyof TrafficFactors)[]).reduce(
    (sum, key) => sum + factors[key] * SCORE_WEIGHTS[key],
    0
  );
  return Math.round(Math.min(100, Math.max(0, raw)) * 10) / 10;
}

/** Tailwind text-color class based on score magnitude. */
export function scoreTextColor(score: number): string {
  if (score >= 80) return 'text-emerald-400';
  if (score >= 65) return 'text-amber-400';
  if (score >= 50) return 'text-orange-400';
  return 'text-rose-500';
}

/** Tailwind bg-color class for progress bars. */
export function scoreBgColor(score: number): string {
  if (score >= 80) return 'bg-emerald-500';
  if (score >= 65) return 'bg-amber-500';
  if (score >= 50) return 'bg-orange-500';
  return 'bg-rose-500';
}

export function scoreLabel(score: number): string {
  if (score >= 85) return 'Very High';
  if (score >= 70) return 'High';
  if (score >= 55) return 'Moderate';
  if (score >= 40) return 'Low';
  return 'Minimal';
}
