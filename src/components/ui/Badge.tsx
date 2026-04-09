import clsx from 'clsx';
import type { ReactNode } from 'react';

type Variant = 'default' | 'green' | 'red' | 'amber' | 'blue' | 'violet';

const styles: Record<Variant, string> = {
  default: 'bg-surface-active  text-slate-400  border-border',
  green:   'bg-emerald-950/60  text-emerald-400 border-emerald-900/60',
  red:     'bg-rose-950/60     text-rose-400    border-rose-900/60',
  amber:   'bg-amber-950/60    text-amber-400   border-amber-900/60',
  blue:    'bg-blue-950/60     text-blue-400    border-blue-900/60',
  violet:  'bg-violet-950/60   text-violet-400  border-violet-900/60',
};

interface Props {
  children:  ReactNode;
  variant?:  Variant;
  className?: string;
}

export function Badge({ children, variant = 'default', className }: Props) {
  return (
    <span className={clsx(
      'inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border',
      styles[variant], className
    )}>
      {children}
    </span>
  );
}
