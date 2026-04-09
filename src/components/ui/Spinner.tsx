import clsx from 'clsx';

interface Props { size?: 'sm' | 'md' | 'lg'; className?: string; }

const sizes = { sm: 'w-4 h-4 border-[1.5px]', md: 'w-6 h-6 border-2', lg: 'w-9 h-9 border-2' };

export function Spinner({ size = 'md', className }: Props) {
  return (
    <div className={clsx(
      'rounded-full border-surface-active border-t-violet-500 animate-spin',
      sizes[size], className
    )} />
  );
}
