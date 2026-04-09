'use client';

import clsx from 'clsx';
import type { StockData, TrafficFactors, DiscoveryFactors, AppMode } from '@/types';
import { ScoreBar } from '../ui/ScoreBar';
import { Badge } from '../ui/Badge';
import { DiscoveryBadge } from './DiscoveryBadge';
import { SCORE_WEIGHTS, scoreTextColor, scoreLabel } from '@/lib/scoring/traffic-score';
import { DISCOVERY_WEIGHTS, discoveryScoreTextColor, discoveryScoreLabel } from '@/lib/scoring/discovery-score';
import { formatVolume } from '@/lib/utils/format';
import { KO } from '@/lib/i18n/ko';

interface Props {
  stock: StockData;
  mode:  AppMode;
}

const TRAFFIC_FACTOR_META: { key: keyof TrafficFactors; label: string }[] = [
  { key: 'trending',  label: KO.factors.trending  },
  { key: 'social',    label: KO.factors.social     },
  { key: 'news',      label: KO.factors.news       },
  { key: 'sentiment', label: KO.factors.sentiment  },
  { key: 'volume',    label: KO.factors.volume     },
  { key: 'momentum',  label: KO.factors.momentum   },
];

const DISCOVERY_FACTOR_META: { key: keyof DiscoveryFactors; label: string }[] = [
  { key: 'mentionSurge', label: KO.discoveryFactors.mentionSurge },
  { key: 'volumeSurge',  label: KO.discoveryFactors.volumeSurge  },
  { key: 'newsSurge',    label: KO.discoveryFactors.newsSurge    },
  { key: 'sizeBonus',    label: KO.discoveryFactors.sizeBonus    },
  { key: 'novelty',      label: KO.discoveryFactors.novelty      },
];

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-[9px] uppercase tracking-widest text-slate-700 font-semibold mb-3">
      {children}
    </h3>
  );
}

function Pill({ label, pct }: { label: string; pct: number }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[11px] text-slate-600 w-12 flex-shrink-0">{label}</span>
      <div className="flex-1 h-1 bg-surface-active rounded-full overflow-hidden">
        <div
          className={clsx(
            'h-full rounded-full',
            label === KO.filter.sentiment.bullish ? 'bg-emerald-500' :
            label === KO.filter.sentiment.bearish ? 'bg-rose-500'    : 'bg-slate-600'
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-[11px] font-mono text-slate-400 tabular w-7 text-right">{pct}%</span>
    </div>
  );
}

function ScoreRing({
  score, color, ringColor, label, sublabel,
}: {
  score: number; color: string; ringColor: string; label: string; sublabel: string;
}) {
  const r       = 34;
  const circumf = 2 * Math.PI * r;
  const offset  = circumf * (1 - score / 100);
  return (
    <div className="flex items-center gap-5">
      <div className="relative w-[88px] h-[88px] flex-shrink-0">
        <svg viewBox="0 0 80 80" className="w-full h-full -rotate-90">
          <circle cx="40" cy="40" r={r} fill="none" stroke="#1a1a2e" strokeWidth="7" />
          <circle
            cx="40" cy="40" r={r}
            fill="none"
            stroke={ringColor}
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={circumf}
            strokeDashoffset={offset}
            className="transition-all duration-1000 ease-out"
            style={{ filter: `drop-shadow(0 0 6px ${ringColor}80)` }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className={clsx('text-[22px] font-bold font-mono tabular leading-none', color)}>
            {Math.round(score)}
          </span>
          <span className="text-[8px] text-slate-700 uppercase tracking-wider mt-0.5">/100</span>
        </div>
      </div>

      <div className="flex-1">
        <p className={clsx('text-base font-semibold', color)}>{label}</p>
        <p className="text-[11px] text-slate-600 mt-0.5">{sublabel}</p>
      </div>
    </div>
  );
}

export function TrafficCard({ stock, mode }: Props) {
  const trafficRingColor = stock.trafficScore >= 80 ? '#34d399' :
                           stock.trafficScore >= 65 ? '#fbbf24' :
                           stock.trafficScore >= 50 ? '#fb923c' : '#f87171';

  const discoveryRingColor = stock.discoveryScore >= 80 ? '#a78bfa' :
                             stock.discoveryScore >= 65 ? '#38bdf8' :
                             stock.discoveryScore >= 50 ? '#22d3ee' : '#64748b';

  const trafficColor   = scoreTextColor(stock.trafficScore);
  const discoveryColor = discoveryScoreTextColor(stock.discoveryScore);

  return (
    <div className="lg:h-full lg:overflow-y-auto p-4 lg:p-5 space-y-6">

      {/* ── Primary score ring (mode-dependent) ─────────────── */}
      {mode === 'discovery' ? (
        <div>
          <SectionLabel>{KO.sections.discoveryScore}</SectionLabel>
          <ScoreRing
            score={stock.discoveryScore}
            color={discoveryColor}
            ringColor={discoveryRingColor}
            label={discoveryScoreLabel(stock.discoveryScore)}
            sublabel={KO.sections.activityLevel}
          />
          {/* Rank + sentiment badges */}
          <div className="flex flex-wrap gap-1 mt-3">
            {stock.rankChange > 0 && (
              <Badge variant="green">▲ {stock.rankChange} {KO.misc.rankUp}</Badge>
            )}
            {stock.rankChange < 0 && (
              <Badge variant="red">▼ {Math.abs(stock.rankChange)} {KO.misc.rankDown}</Badge>
            )}
            {stock.rankChange === 0 && (
              <Badge variant="default">{KO.misc.rankStable}</Badge>
            )}
            <Badge variant={
              stock.sentiment === 'bullish' ? 'green' :
              stock.sentiment === 'bearish' ? 'red'   : 'default'
            }>
              {KO.filter.sentiment[stock.sentiment]}
            </Badge>
          </div>
        </div>
      ) : (
        <div>
          <SectionLabel>{KO.sections.trafficScore}</SectionLabel>
          <ScoreRing
            score={stock.trafficScore}
            color={trafficColor}
            ringColor={trafficRingColor}
            label={scoreLabel(stock.trafficScore)}
            sublabel={KO.sections.activityLevel}
          />
          <div className="flex flex-wrap gap-1 mt-3">
            {stock.rankChange > 0 && (
              <Badge variant="green">▲ {stock.rankChange} {KO.misc.rankUp}</Badge>
            )}
            {stock.rankChange < 0 && (
              <Badge variant="red">▼ {Math.abs(stock.rankChange)} {KO.misc.rankDown}</Badge>
            )}
            {stock.rankChange === 0 && (
              <Badge variant="default">{KO.misc.rankStable}</Badge>
            )}
            <Badge variant={
              stock.sentiment === 'bullish' ? 'green' :
              stock.sentiment === 'bearish' ? 'red'   : 'default'
            }>
              {KO.filter.sentiment[stock.sentiment]}
            </Badge>
          </div>
        </div>
      )}

      {/* ── Signals ──────────────────────────────────────────── */}
      {stock.signals.length > 0 && (
        <div>
          <SectionLabel>{KO.sections.signals}</SectionLabel>
          <div className="flex flex-wrap gap-1.5">
            {stock.signals.map(sig => (
              <DiscoveryBadge key={sig.type} signal={sig} size="sm" />
            ))}
          </div>
        </div>
      )}

      {/* ── Factor breakdown (mode-dependent) ───────────────── */}
      {mode === 'discovery' ? (
        <div>
          <SectionLabel>{KO.sections.discoveryFactors}</SectionLabel>
          <div className="space-y-2.5">
            {DISCOVERY_FACTOR_META.map(({ key, label }) => (
              <ScoreBar
                key={key}
                label={`${label} · ${(DISCOVERY_WEIGHTS[key] * 100).toFixed(0)}%`}
                value={stock.discoveryFactors[key]}
              />
            ))}
          </div>
        </div>
      ) : (
        <div>
          <SectionLabel>{KO.sections.factorBreakdown}</SectionLabel>
          <div className="space-y-2.5">
            {TRAFFIC_FACTOR_META.map(({ key, label }) => (
              <ScoreBar
                key={key}
                label={`${label} · ${(SCORE_WEIGHTS[key] * 100).toFixed(0)}%`}
                value={stock.factors[key]}
              />
            ))}
          </div>
        </div>
      )}

      {/* ── Sentiment ────────────────────────────────────────── */}
      <div>
        <SectionLabel>{KO.sections.marketSentiment}</SectionLabel>
        <div className="space-y-2">
          <Pill label={KO.filter.sentiment.bullish} pct={stock.sentimentBull}    />
          <Pill label={KO.filter.sentiment.bearish} pct={stock.sentimentBear}    />
          <Pill label={KO.filter.sentiment.neutral} pct={stock.sentimentNeutral} />
        </div>
        <p className="text-[10px] text-slate-700 mt-2.5">
          {formatVolume(stock.socialMentions)} {KO.misc.mentions} &nbsp;
          <span className={stock.socialMentionSurge >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
            {stock.socialMentionSurge >= 0 ? '+' : ''}{stock.socialMentionSurge}% {KO.misc.vsAvg}
          </span>
        </p>
      </div>

      {/* ── Why trending ─────────────────────────────────────── */}
      <div>
        <SectionLabel>{KO.sections.whyTrending}</SectionLabel>
        <div className="space-y-2">
          {(stock.trendingReasonsKo ?? stock.trendingReasons).map((reason, i) => (
            <div key={i} className="flex items-start gap-2 text-[12px] text-slate-400">
              <span className="flex-shrink-0 mt-0.5 text-[13px]">
                {['🔥', '📊', '📈', '⚡', '🎯'][i] ?? '·'}
              </span>
              <span className="leading-relaxed">{reason}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ── Key stats ────────────────────────────────────────── */}
      <div>
        <SectionLabel>{KO.sections.keyStats}</SectionLabel>
        <div className="grid grid-cols-2 gap-1.5">
          {[
            { l: KO.stats.pe,         v: stock.pe         ? stock.pe.toFixed(1)          : '—' },
            { l: KO.stats.beta,       v: stock.beta        ? stock.beta.toFixed(2)        : '—' },
            { l: KO.stats.shortFloat, v: stock.shortFloat  ? `${stock.shortFloat}%`       : '—' },
            { l: KO.stats.relVolume,  v: `${stock.relVolume.toFixed(2)}x`                      },
            { l: KO.stats.news24h,    v: String(stock.newsCount)                               },
            { l: KO.stats.sectorRank, v: `#${stock.sectorRank ?? '—'}`                        },
          ].map(({ l, v }) => (
            <div key={l} className="bg-surface-card rounded-md p-2.5 border border-border">
              <p className="text-[10px] text-slate-700 mb-0.5">{l}</p>
              <p className="text-[12px] font-mono text-slate-300 tabular">{v}</p>
            </div>
          ))}
        </div>
      </div>

      {/* ── Secondary ring (always show the other score) ─────── */}
      <div>
        <SectionLabel>
          {mode === 'discovery' ? KO.sections.trafficScore : KO.sections.discoveryScore}
        </SectionLabel>
        <div className="flex items-center gap-3">
          <div className="relative w-12 h-12 flex-shrink-0">
            <svg viewBox="0 0 80 80" className="w-full h-full -rotate-90">
              <circle cx="40" cy="40" r={34} fill="none" stroke="#1a1a2e" strokeWidth="9" />
              <circle
                cx="40" cy="40" r={34}
                fill="none"
                stroke={mode === 'discovery' ? trafficRingColor : discoveryRingColor}
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 34}
                strokeDashoffset={2 * Math.PI * 34 * (1 - (mode === 'discovery' ? stock.trafficScore : stock.discoveryScore) / 100)}
                className="transition-all duration-1000 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <span className={clsx('text-[11px] font-bold font-mono tabular',
                mode === 'discovery' ? trafficColor : discoveryColor
              )}>
                {Math.round(mode === 'discovery' ? stock.trafficScore : stock.discoveryScore)}
              </span>
            </div>
          </div>
          <div>
            <p className={clsx('text-[13px] font-semibold',
              mode === 'discovery' ? trafficColor : discoveryColor
            )}>
              {mode === 'discovery'
                ? scoreLabel(stock.trafficScore)
                : discoveryScoreLabel(stock.discoveryScore)
              }
            </p>
            <p className="text-[10px] text-slate-700 mt-0.5">
              {mode === 'discovery' ? KO.sections.trafficScore : KO.sections.discoveryScore}
            </p>
          </div>
        </div>
      </div>

    </div>
  );
}
