import { useRef, type MouseEvent } from 'react';
import { IconMoon, IconSun } from '@tabler/icons-react';
import { AnimatePresence, motion } from 'motion/react';
import { getTransition, normalizeRefreshRate } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { usePrefsStore } from '@/stores/prefsStore';

interface ThemeToggleProps {
  className?: string;
}

/**
 * Exact Orvian PC EaseUI-style circular clip-path View Transition theme toggle.
 * Expands the newly selected theme smoothly from the exact button coordinates.
 */
export function ThemeToggle({ className }: ThemeToggleProps) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const theme = usePrefsStore((s) => s.prefs.theme);
  const refreshRate = normalizeRefreshRate(usePrefsStore((s) => s.prefs.refresh_rate));
  const updatePrefs = usePrefsStore((s) => s.updatePrefs);

  const isDark =
    theme === 'dark' ||
    (theme === 'system' &&
      typeof window !== 'undefined' &&
      !window.matchMedia?.('(prefers-color-scheme: light)').matches);

  const handleToggle = (e: MouseEvent<HTMLButtonElement>) => {
    const nextTheme = isDark ? 'light' : 'dark';
    const rect = btnRef.current?.getBoundingClientRect();
    const x = rect ? rect.left + rect.width / 2 : e.clientX;
    const y = rect ? rect.top + rect.height / 2 : e.clientY;
    const maxRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    );

    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> };
    };

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!doc.startViewTransition || reduceMotion) {
      void updatePrefs({ theme: nextTheme });
      return;
    }

    const transition = doc.startViewTransition(() => {
      document.documentElement.setAttribute('data-theme', nextTheme);
      document.documentElement.classList.toggle('dark', nextTheme === 'dark');
      void updatePrefs({ theme: nextTheme });
    });

    void transition.ready.then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${maxRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 420,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          pseudoElement: '::view-transition-new(root)',
        },
      );
    });
  };

  const iconTransition = getTransition(refreshRate, 'snappy');

  return (
    <button
      ref={btnRef}
      type="button"
      aria-label={isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
      onClick={handleToggle}
      className={cn(
        'size-10 rounded-full bg-tray border border-border-subtle flex items-center justify-center text-ink-secondary active:scale-[0.94] transition-transform cursor-pointer overflow-hidden',
        className,
      )}
    >
      <AnimatePresence mode="wait" initial={false}>
        {isDark ? (
          <motion.span
            key="moon"
            initial={{ rotate: -60, scale: 0.6, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            exit={{ rotate: 60, scale: 0.6, opacity: 0 }}
            transition={iconTransition}
            className="flex items-center justify-center"
          >
            <IconMoon size={18} stroke={1.75} />
          </motion.span>
        ) : (
          <motion.span
            key="sun"
            initial={{ rotate: 60, scale: 0.6, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            exit={{ rotate: -60, scale: 0.6, opacity: 0 }}
            transition={iconTransition}
            className="flex items-center justify-center"
          >
            <IconSun size={18} stroke={1.75} />
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  );
}
