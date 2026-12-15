import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeToggle } from '@/components/ThemeToggle';
import { DEFAULT_PREFS, usePrefsStore } from '@/stores/prefsStore';

vi.mock('@/lib/tauri', async (orig) => {
  const actual = await orig<typeof import('@/lib/tauri')>();
  return {
    ...actual,
    api: {
      ...actual.api,
      savePreferences: vi.fn().mockResolvedValue(undefined),
      getPreferences: vi.fn().mockResolvedValue(null),
      getPinnedSpaces: vi.fn().mockResolvedValue([]),
      getCacheStats: vi.fn().mockResolvedValue({ disk_bytes: 0, limit_mb: 512 }),
    },
  };
});

describe('ThemeToggle and 120Hz/60Hz prefsStore', () => {
  beforeEach(() => {
    usePrefsStore.setState({ prefs: { ...DEFAULT_PREFS } });
    document.documentElement.setAttribute('data-theme', 'dark');
    document.documentElement.setAttribute('data-fps', '120');
    document.documentElement.classList.add('dark');
  });

  it('toggles dark <-> light cleanly without startViewTransition', () => {
    render(<ThemeToggle />);
    const btn = screen.getByRole('button', { name: /Passer en mode clair/i });
    fireEvent.click(btn);
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: /Passer en mode sombre/i }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('updates data-fps attribute when toggling 60Hz mode', async () => {
    await usePrefsStore.getState().updatePrefs({ refresh_rate: '60hz' });
    expect(usePrefsStore.getState().prefs.refresh_rate).toBe('60hz');
    expect(document.documentElement.getAttribute('data-fps')).toBe('60');

    await usePrefsStore.getState().updatePrefs({ refresh_rate: '120hz' });
    expect(document.documentElement.getAttribute('data-fps')).toBe('120');
  });
});
