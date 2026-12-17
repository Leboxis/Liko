import type { ReactNode } from 'react';
import { IconX } from '@tabler/icons-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';

type ToastTone = 'neutral' | 'danger' | 'cta';

interface ToastProps {
  open: boolean;
  tone?: ToastTone;
  shape?: 'sheet' | 'pill';
  role?: 'status' | 'alert';
  children: ReactNode;
  actions?: ReactNode;
  onDismiss?: () => void;
  dismissLabel?: string;
  className?: string;
}

const SPRING = { type: 'spring' as const, stiffness: 460, damping: 34, mass: 0.8 };

const TONES: Record<ToastTone, string> = {
  neutral: 'border-border-default bg-surface text-ink',
  danger: 'border-danger-border bg-danger-soft text-ink',
  cta: 'border-border-default bg-cta text-cta-ink',
};

export function Toast({
  open,
  tone = 'neutral',
  shape = 'sheet',
  role = 'status',
  children,
  actions,
  onDismiss,
  dismissLabel = 'Fermer',
  className,
}: ToastProps) {
  const reduced = useReducedMotion();
  const offset = reduced ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.97 };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role={role}
          aria-live={role === 'alert' ? 'assertive' : 'polite'}
          initial={offset}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={offset}
          transition={reduced ? { duration: 0.01 } : SPRING}
          className={cn(
            'pointer-events-auto flex w-full items-center gap-2.5 border px-3.5 py-2.5 shadow-[var(--shadow-popover)]',
            shape === 'pill' ? 'rounded-pill' : 'rounded-sheet',
            TONES[tone],
            className,
          )}
        >
          {children}
          {actions}
          {onDismiss && (
            <button
              type="button"
              aria-label={dismissLabel}
              onClick={onDismiss}
              className={cn(
                'hit-target flex size-8 shrink-0 items-center justify-center rounded-full transition-transform duration-[90ms] active:scale-90 cursor-pointer focus-ring',
                tone === 'cta' ? 'text-cta-ink/70' : 'text-ink-secondary',
              )}
            >
              <IconX size={14} stroke={2} aria-hidden="true" />
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
