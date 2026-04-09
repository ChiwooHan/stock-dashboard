import clsx from 'clsx';
import type { StockSignal, SignalType } from '@/types';

const STYLES: Record<SignalType, string> = {
  newSpike:          'bg-violet-500/20 text-violet-300 border-violet-600/40',
  volumeSpike:       'bg-amber-500/20  text-amber-300  border-amber-600/40',
  newsFlood:         'bg-sky-500/20    text-sky-300    border-sky-600/40',
  smallCapAttention: 'bg-emerald-500/20 text-emerald-300 border-emerald-600/40',
  shortSqueeze:      'bg-rose-500/20   text-rose-300   border-rose-600/40',
  momentumBreak:     'bg-orange-500/20 text-orange-300  border-orange-600/40',
};

interface Props {
  signal: StockSignal;
  size?: 'xs' | 'sm';
}

export function DiscoveryBadge({ signal, size = 'xs' }: Props) {
  return (
    <span className={clsx(
      'inline-flex items-center rounded border font-medium leading-none whitespace-nowrap',
      size === 'xs' ? 'text-[9px] px-1 py-0.5' : 'text-[11px] px-1.5 py-0.5',
      STYLES[signal.type]
    )}>
      {signal.labelKo}
    </span>
  );
}
