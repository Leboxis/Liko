import { describe, expect, it, vi } from 'vitest';
import { createRafThrottle, getSpring, getTransition, normalizeRefreshRate } from '@/lib/motion';

describe('120Hz / 60Hz motion engine', () => {
  it('returns high-stiffness springs in 120hz mode and lightweight tweens in 60hz mode', () => {
    const s120 = getSpring('120hz', 'snappy') as { type: string; stiffness: number; damping: number };
    expect(s120.type).toBe('spring');
    expect(s120.stiffness).toBeGreaterThanOrEqual(420);
    expect(s120.damping).toBeGreaterThanOrEqual(30);

    const s60 = getSpring('60hz', 'snappy') as { type: string; duration: number };
    expect(s60.type).toBe('tween');
    expect(s60.duration).toBeLessThanOrEqual(0.2);
  });

  it('respects reducedMotion', () => {
    expect(getTransition('120hz', 'pill', true)).toEqual({ duration: 0.01 });
  });

  it('normalizes unknown refresh rates to 120hz', () => {
    expect(normalizeRefreshRate('60hz')).toBe('60hz');
    expect(normalizeRefreshRate('120hz')).toBe('120hz');
    expect(normalizeRefreshRate(undefined)).toBe('120hz');
  });

  it('throttles 60hz callbacks at ~16.6ms intervals', () => {
    const cb = vi.fn();
    let now = 100;
    const spy = vi.spyOn(performance, 'now').mockImplementation(() => now);
    const throttled = createRafThrottle('60hz', cb);
    throttled(1);
    now = 108;
    throttled(2);
    now = 120;
    throttled(3);
    expect(cb).toHaveBeenCalledTimes(2);
    expect(cb).toHaveBeenNthCalledWith(1, 1);
    expect(cb).toHaveBeenNthCalledWith(2, 3);
    spy.mockRestore();
  });
});
