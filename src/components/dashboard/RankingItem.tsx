import clsx from 'clsx';
import type { StockData, AppMode } from '@/types';
import { formatChangePct } from '@/lib/utils/format';
import { scoreTextColor, scoreBgColor } from '@/lib/scoring/traffic-score';
import { discoveryScoreTextColor } from '@/lib/scoring/discovery-score';
import { DiscoveryBadge } from './DiscoveryBadge';

interface Props {
  stock:      StockData;
  isSelected: boolean;
  onClick:    () => void;
  mode:       AppMode;
}

function RankChangeBadge({ change }: { change: number }) {
  if (change === 0) return <span className="text-slate-800 text-[10px] w-5 text-center">—</span>;
  const up = change > 0;
  return (
    <span className={clsx('text-[10px] w-5 text-center tabular leading-none', up ? 'text-emerald-600' : 'text-rose-600')}>
      {up ? '▲' : '▼'}{Math.abs(change)}
    </span>
  );
}

export function RankingItem({ stock, isSelected, onClick, mode }: Props) {
  const isDiscovery  = mode === 'discovery';
  const primaryScore = isDiscovery ? stock.discoveryScore : stock.trafficScore;
  const scoreColor   = isDiscovery
    ? discoveryScoreTextColor(stock.discoveryScore)
    : scoreTextColor(stock.trafficScore);
  const barColor     = scoreBgColor(stock.trafficScore);
  const priceColor   = stock.priceChangePct >= 0 ? 'text-emerald-400' : 'text-rose-400';

  return (
    <button
      onClick={onClick}
      className={clsx(
        'w-full text-left px-3 py-3 lg:py-2.5 border-l-2 transition-all duration-150',
        isSelected
          ? 'bg-surface-card border-violet-600'
          : 'border-transparent hover:bg-surface-hover hover:border-border-bright'
      )}
    >
      {/* Row 1: rank · change · ticker · score */}
      <div className="flex items-center gap-1.5">
        <span className="text-[11px] text-slate-700 font-mono w-4 text-right flex-shrink-0 tabular">
          {stock.rank}
        </span>
        <RankChangeBadge change={stock.rankChange} />
        <span className="font-mono font-bold text-[13px] text-slate-100 tracking-wider flex-1">
          {stock.ticker}
        </span>
        <span className={clsx('text-[12px] font-mono font-semibold tabular', scoreColor)}>
          {primaryScore.toFixed(1)}
        </span>
      </div>

      {/* Row 2: company name · price change */}
      <div className="flex items-center justify-between mt-0.5 pl-[26px]">
        <span className="text-[11px] text-slate-600 truncate mr-2 flex-1 min-w-0">
          {stock.companyName}
        </span>
        <span className={clsx('text-[11px] font-mono tabular flex-shrink-0', priceColor)}>
          {formatChangePct(stock.priceChangePct)}
        </span>
      </div>

      {/* Discovery mode: extra metrics row */}
      {isDiscovery && (
        <div className="flex items-center gap-2 mt-1 pl-[26px]">
          <span className="text-[10px] text-slate-700 font-mono tabular">
            {stock.relVolume.toFixed(1)}x
          </span>
          {stock.socialMentionSurge >= 0
            ? <span className="text-[10px] text-violet-500 font-mono tabular">
                +{stock.socialMentionSurge}%
              </span>
            : <span className="text-[10px] text-slate-700 font-mono tabular">
                {stock.socialMentionSurge}%
              </span>
          }
        </div>
      )}

      {/* Signal badges — show top 2 */}
      {stock.signals.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-1.5 pl-[26px]">
          {stock.signals.slice(0, 2).map(sig => (
            <DiscoveryBadge key={sig.type} signal={sig} size="xs" />
          ))}
        </div>
      )}

      {/* Score bar */}
      <div className="mt-1.5 pl-[26px] h-0.5 bg-border-muted rounded-full overflow-hidden">
        <div
          className={clsx('h-full rounded-full transition-all duration-700', barColor)}
          style={{ width: `${stock.trafficScore}%` }}
        />
      </div>
    </button>
  );
}
