import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProfileView } from '@/components/ProfileView';
import { SettingsView } from '@/components/SettingsView';
import { DEFAULT_PREFS, usePrefsStore } from '@/stores/prefsStore';

vi.mock('@/lib/tauri', async (orig) => {
  const actual = await orig<typeof import('@/lib/tauri')>();
  return {
    ...actual,
    api: {
      ...actual.api,
      savePreferences: vi.fn().mockResolvedValue(undefined),
      clearThumbCache: vi.fn().mockResolvedValue(0),
      getCacheStats: vi.fn().mockResolvedValue({ disk_bytes: 0, limit_mb: 512 }),
    },
  };
});

describe('ProfileView & SettingsView', () => {
  beforeEach(() => {
    usePrefsStore.setState({ prefs: { ...DEFAULT_PREFS } });
    document.documentElement.setAttribute('data-fps', '120');
  });

  it('exposes Stockage, Corbeille, and Réglages from ProfileView', () => {
    const onOpenSubView = vi.fn();
    render(<ProfileView onOpenSubView={onOpenSubView} />);
    fireEvent.click(screen.getByText('Stockage'));
    expect(onOpenSubView).toHaveBeenCalledWith('storage');
    fireEvent.click(screen.getByText('Corbeille'));
    expect(onOpenSubView).toHaveBeenCalledWith('trash');
    fireEvent.click(screen.getByText('Réglages'));
    expect(onOpenSubView).toHaveBeenCalledWith('settings');
  });

  it('switches between 120Hz and 60Hz in SettingsView', () => {
    render(<SettingsView />);
    const btn60 = screen.getByRole('tab', { name: /60Hz Éco/i });
    fireEvent.click(btn60);
    expect(usePrefsStore.getState().prefs.refresh_rate).toBe('60hz');
    expect(document.documentElement.getAttribute('data-fps')).toBe('60');
  });
});
