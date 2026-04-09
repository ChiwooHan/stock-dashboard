import clsx from 'clsx';
import { scoreBgColor } from '@/lib/scoring/traffic-score';

interface Props {
  label:     string;
  value:     number;   // 0–100
  className?: string;
}

export function ScoreBar({ label, value, className }: Props) {
  return (
    <div className={clsx('space-y-1.5', className)}>
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-slate-500">{label}</span>
        <span className="text-[11px] font-mono text-slate-300 tabular">{value}</span>
      </div>
      <div className="h-1 bg-surface-active rounded-full overflow-hidden">
        <div
          className={clsx('h-full rounded-full transition-all duration-700 ease-out', scoreBgColor(value))}
          style={{ width: `${value}%` }}
        />
      </div>
    </div>
  );
}
