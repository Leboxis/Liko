import { IconLoader2 } from '@tabler/icons-react';
import { cn } from '@/lib/utils';

interface SpinnerProps {
  size?: number;
  className?: string;
  label?: string;
}

export function Spinner({ size = 20, className, label = 'Chargement' }: SpinnerProps) {
  return (
    <span
      role="status"
      aria-label={label}
      className={cn('inline-flex items-center justify-center', className)}
    >
      <IconLoader2 size={size} stroke={2} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
    </span>
  );
}
