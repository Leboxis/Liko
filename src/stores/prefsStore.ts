import { create } from 'zustand';
import { normalizeRefreshRate, type RefreshRate } from '../lib/motion';
import { accentTextInk, DEFAULT_ACCENT, inkOnFill } from '../lib/palette';
import { api, type CacheStats, type PinnedSpace, type UserPreferences } from '../lib/tauri';
import { useDriveStore } from './driveStore';

export const DEFAULT_PREFS: UserPreferences = {
  theme: 'dark',
  accent: '#FF007A',
  refresh_rate: '120hz',
  card_width: 170,
  card_aspect: '4:3',
  show_size: true,
  show_date: false,
  show_categories: true,
  show_extension: false,
  default_view: 'grid',
  double_click_action: 'quicklook',
  conflict_policy: 'rename',
  download_dir: '',
  thumb_cache_mb: 512,
  shortcuts: {
    search: 'Ctrl+K',
    quicklook: 'Space',
    rename: 'F2',
    trash: 'Delete',
    new_folder: 'Ctrl+Shift+N',
  },
  video_player: {
    controls_position: 'floating',
    layout: 'standard',
    controls_order: ['play', 'skip_back', 'skip_forward', 'volume', 'speed', 'fullscreen'],
    auto_hide: true,
  },
};

let themeTransitionTimer: number | null = null;
let systemThemeListenerAttached = false;

export function applyThemeAndAccent(prefs: UserPreferences) {
  const root = document.documentElement;
  const resolved =
    prefs.theme === 'system'
      ? window.matchMedia?.('(prefers-color-scheme: light)').matches
        ? 'light'
        : 'dark'
      : prefs.theme;
  const fps: RefreshRate = normalizeRefreshRate(prefs.refresh_rate);

  root.classList.add('theme-transition');
  root.setAttribute('data-theme', resolved);
  root.setAttribute('data-fps', fps === '60hz' ? '60' : '120');
  root.classList.toggle('dark', resolved === 'dark');
  const accent = prefs.accent || DEFAULT_ACCENT;
  root.style.setProperty('--user-accent', accent);
  root.style.setProperty('--user-accent-ink', inkOnFill(accent));
  root.style.setProperty('--user-accent-text', accentTextInk(accent, resolved === 'dark'));
  root.style.setProperty('--grid-card-min', `${prefs.card_width}px`);

  const metaTheme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])');
  if (metaTheme) {
    metaTheme.content = resolved === 'dark' ? '#18181A' : '#F4F3EF';
  }

  if (themeTransitionTimer != null) window.clearTimeout(themeTransitionTimer);
  themeTransitionTimer = window.setTimeout(() => {
    themeTransitionTimer = null;
    root.classList.remove('theme-transition');
  }, 260);
}

function ensureSystemThemeListener() {
  if (systemThemeListenerAttached || typeof window === 'undefined' || !window.matchMedia) return;
  const mq = window.matchMedia('(prefers-color-scheme: light)');
  if (typeof mq.addEventListener !== 'function') return;
  systemThemeListenerAttached = true;
  mq.addEventListener('change', () => {
    const current = usePrefsStore.getState().prefs;
    if (current.theme === 'system') {
      applyThemeAndAccent(current);
    }
  });
}

interface PrefsState {
  prefs: UserPreferences;
  pinnedSpaces: PinnedSpace[];
  cacheStats: CacheStats;
  loadPrefs: () => Promise<void>;
  updatePrefs: (patch: Partial<UserPreferences>) => Promise<void>;
  savePinnedSpaces: (spaces: PinnedSpace[]) => Promise<void>;
  pinFolder: (folderId: number, label: string, color?: string) => Promise<void>;
  unpinFolder: (folderId: number) => Promise<void>;
  refreshCacheStats: () => Promise<void>;
  clearThumbCache: () => Promise<void>;
}

export const usePrefsStore = create<PrefsState>((set, get) => ({
  prefs: DEFAULT_PREFS,
  pinnedSpaces: [],
  cacheStats: { disk_bytes: 0, limit_mb: 512 },

  loadPrefs: async () => {
    try {
      const [loadedPrefs, spaces, stats] = await Promise.all([
        api.getPreferences().catch(() => null),
        api.getPinnedSpaces().catch(() => []),
        api.getCacheStats().catch(() => ({ disk_bytes: 0, limit_mb: 512 })),
      ]);
      const merged: UserPreferences = loadedPrefs
        ? {
            ...DEFAULT_PREFS,
            ...loadedPrefs,
            refresh_rate: normalizeRefreshRate(loadedPrefs.refresh_rate),
            shortcuts: { ...DEFAULT_PREFS.shortcuts, ...(loadedPrefs.shortcuts ?? {}) },
            video_player: { ...DEFAULT_PREFS.video_player, ...loadedPrefs.video_player },
          }
        : DEFAULT_PREFS;
      ensureSystemThemeListener();
      applyThemeAndAccent(merged);
      set({
        prefs: merged,
        pinnedSpaces: spaces ?? [],
        cacheStats: stats ?? { disk_bytes: 0, limit_mb: merged.thumb_cache_mb },
      });
      useDriveStore
        .getState()
        .setViewMode(merged.default_view === 'list' ? 'list' : 'grid');
    } catch {
      applyThemeAndAccent(DEFAULT_PREFS);
    }
  },

  updatePrefs: async (patch) => {
    const next: UserPreferences = {
      ...get().prefs,
      ...patch,
      refresh_rate: normalizeRefreshRate(patch.refresh_rate ?? get().prefs.refresh_rate),
    };
    applyThemeAndAccent(next);
    set({ prefs: next });
    try {
      await api.savePreferences(next);
    } catch {
      // persisted on next successful write
    }
  },

  savePinnedSpaces: async (spaces) => {
    set({ pinnedSpaces: spaces });
    await api.savePinnedSpaces(spaces);
  },

  pinFolder: async (folderId, label, color = '#FF007A') => {
    const existing = get().pinnedSpaces;
    if (existing.some((s) => s.folder_id === folderId)) return;
    const next: PinnedSpace[] = [
      ...existing,
      { folder_id: folderId, label, color, sort_order: existing.length },
    ];
    await get().savePinnedSpaces(next);
  },

  unpinFolder: async (folderId) => {
    const next = get()
      .pinnedSpaces.filter((s) => s.folder_id !== folderId)
      .map((s, idx) => ({ ...s, sort_order: idx }));
    await get().savePinnedSpaces(next);
  },

  refreshCacheStats: async () => {
    const stats = await api.getCacheStats().catch(() => null);
    if (stats) set({ cacheStats: stats });
  },

  clearThumbCache: async () => {
    await api.clearThumbCache();
    await get().refreshCacheStats();
  },
}));
