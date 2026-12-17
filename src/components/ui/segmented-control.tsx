import { motion, useReducedMotion } from 'motion/react';
import { getTransition, type RefreshRate } from '@/lib/motion';
import { cn } from '@/lib/utils';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  badge?: string;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  layoutId: string;
  refreshRate?: RefreshRate;
  className?: string;
}

/**
 * devlibraries.com / Motion Primitives style segmented control with shared layoutId spring pill.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  layoutId,
  refreshRate = '120hz',
  className,
}: SegmentedControlProps<T>) {
  const reduced = useReducedMotion();
  const transition = getTransition(refreshRate, 'pill', reduced);

  return (
    <div
      role="tablist"
      className={cn(
        'relative inline-flex w-full items-center rounded-full border border-border-subtle bg-tray p-1 gap-0.5',
        className,
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              'focus-ring relative z-10 flex-1 min-h-[36px] px-2.5 rounded-full text-[13px] font-medium transition-colors cursor-pointer flex items-center justify-center gap-1.5',
              active ? 'text-ink' : 'text-ink-secondary',
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={transition}
                className="absolute inset-0 -z-10 rounded-full bg-surface border border-border-subtle shadow-[var(--shadow-xs)] will-change-transform"
              />
            )}
            <span className="truncate">{opt.label}</span>
            {opt.badge && (
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[var(--badge-pink-bg)] text-[var(--badge-pink-ink)] tabular-data">
                {opt.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
