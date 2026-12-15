import type { Transition } from 'motion/react';

export type RefreshRate = '120hz' | '60hz';
export type MotionPreset = 'snappy' | 'pill' | 'sheet' | 'popover' | 'page';

const SPRINGS_120: Record<MotionPreset, Transition> = {
  snappy: { type: 'spring', stiffness: 480, damping: 34, mass: 0.78 },
  pill: { type: 'spring', stiffness: 520, damping: 36, mass: 0.75 },
  sheet: { type: 'spring', stiffness: 420, damping: 34, mass: 0.85 },
  popover: { type: 'spring', stiffness: 440, damping: 32, mass: 0.8 },
  page: { type: 'spring', stiffness: 380, damping: 34, mass: 0.82 },
};

const TWEENS_60: Record<MotionPreset, Transition> = {
  snappy: { type: 'tween', duration: 0.15, ease: [0.2, 0, 0, 1] },
  pill: { type: 'tween', duration: 0.18, ease: [0.22, 1, 0.36, 1] },
  sheet: { type: 'tween', duration: 0.22, ease: [0.22, 1, 0.36, 1] },
  popover: { type: 'tween', duration: 0.16, ease: [0.22, 1, 0.36, 1] },
  page: { type: 'tween', duration: 0.2, ease: [0.22, 1, 0.36, 1] },
};

export function normalizeRefreshRate(rate?: string | null): RefreshRate {
  return rate === '60hz' ? '60hz' : '120hz';
}

export function getSpring(rate: RefreshRate, preset: MotionPreset = 'snappy'): Transition {
  return rate === '60hz' ? TWEENS_60[preset] : SPRINGS_120[preset];
}

export function getTransition(
  rate: RefreshRate,
  preset: MotionPreset = 'snappy',
  reducedMotion?: boolean | null,
): Transition {
  if (reducedMotion) return { duration: 0.01 };
  return getSpring(rate, preset);
}

/**
 * Throttles high-frequency pointer/scrub updates: native 120Hz (~8.3ms) vs 60Hz (~16.6ms).
 */
export function createRafThrottle<T extends unknown[]>(
  rate: RefreshRate,
  fn: (...args: T) => void,
): (...args: T) => void {
  const minIntervalMs = rate === '60hz' ? 16.6 : 0;
  let lastRun = 0;
  return (...args: T) => {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (minIntervalMs === 0 || now - lastRun >= minIntervalMs) {
      lastRun = now;
      fn(...args);
    }
  };
}
