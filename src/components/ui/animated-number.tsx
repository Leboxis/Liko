import { useEffect, useState } from 'react';
import { animate, useReducedMotion } from 'motion/react';
import { type RefreshRate } from '@/lib/motion';
import { cn } from '@/lib/utils';

interface AnimatedNumberProps {
  value: number;
  format?: (n: number) => string;
  refreshRate?: RefreshRate;
  className?: string;
}

/**
 * devlibraries.com / ui-vault style tabular-nums animated counter.
 */
export function AnimatedNumber({
  value,
  format = (n) => Math.round(n).toString(),
  refreshRate = '120hz',
  className,
}: AnimatedNumberProps) {
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    if (reduced || !Number.isFinite(value)) {
      setDisplay(value);
      return;
    }
    const ctrl = animate(display, value, {
      duration: refreshRate === '60hz' ? 0.25 : 0.42,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setDisplay(latest),
    });
    return () => ctrl.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, refreshRate, reduced]);

  return <span className={cn('tabular-data', className)}>{format(display)}</span>;
}
