import { memo, useState } from 'react';
import { IconLogout, IconSparkles, IconTrash } from '@tabler/icons-react';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { ThemeToggle } from '@/components/ThemeToggle';
import { formatBytes } from '@/lib/format';
import { normalizeRefreshRate, type RefreshRate } from '@/lib/motion';
import { api } from '@/lib/tauri';
import { useDriveStore } from '@/stores/driveStore';
import { usePrefsStore } from '@/stores/prefsStore';

const ACCENT_PRESETS = [
  { name: 'Rose Liko', value: '#FF007A' },
  { name: 'Bleu iOS', value: '#008AFD' },
  { name: 'Violet', value: '#5A0EF4' },
  { name: 'Orange', value: '#E85D22' },
  { name: 'Émeraude', value: '#10B981' },
];

export const SettingsView = memo(function SettingsView() {
  const prefs = usePrefsStore((s) => s.prefs);
  const cacheStats = usePrefsStore((s) => s.cacheStats);
  const updatePrefs = usePrefsStore((s) => s.updatePrefs);
  const clearThumbCache = usePrefsStore((s) => s.clearThumbCache);
  const setAuthenticated = useDriveStore((s) => s.setAuthenticated);
  const [clearing, setClearing] = useState(false);

  const refreshRate: RefreshRate = normalizeRefreshRate(prefs.refresh_rate);

  const handleClearCache = async () => {
    setClearing(true);
    try {
      await clearThumbCache();
    } finally {
      setClearing(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await api.authClearToken();
    } catch {
      // ignore IPC errors when running outside Tauri
    } finally {
      setAuthenticated(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 px-3 pt-3 pb-28">
      {/* Performance & Refresh Rate (120Hz / 60Hz) */}
      <section className="flex flex-col gap-2">
        <span className="px-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
          Fluidité & Animations
        </span>
        <div className="rounded-[20px] border border-border-subtle bg-surface p-4 shadow-[var(--shadow-card)] flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <IconSparkles size={18} style={{ color: 'var(--user-accent)' }} />
              <span className="text-[14.5px] font-semibold text-ink">Fréquence d’affichage</span>
            </div>
            <Badge variant={refreshRate === '120hz' ? 'pink' : 'neutral'}>
              {refreshRate === '120hz' ? '120 Hz' : '60 Hz'}
            </Badge>
          </div>

          <SegmentedControl<RefreshRate>
            layoutId="liko-refresh-rate"
            value={refreshRate}
            refreshRate={refreshRate}
            onChange={(val) => void updatePrefs({ refresh_rate: val })}
            options={[
              { value: '120hz', label: '120Hz Fluide' },
              { value: '60hz', label: '60Hz Éco' },
            ]}
          />

          <p className="text-[12px] leading-relaxed text-ink-secondary">
            {refreshRate === '120hz'
              ? 'Ressorts physiques haute fréquence, suivi tactile 1:1 et flou Liquid Glass complet.'
              : 'Animations allégées cadencées à 60 fps et flou GPU réduit pour préserver la batterie.'}
          </p>
        </div>
      </section>

      {/* Appearance: Dark/Light + Accent */}
      <section className="flex flex-col gap-2">
        <span className="px-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
          Apparence
        </span>
        <div className="rounded-[20px] border border-border-subtle bg-surface p-4 shadow-[var(--shadow-card)] flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[14.5px] font-medium text-ink">Thème Sombre / Clair</p>
              <p className="text-[12px] text-ink-secondary">
                Transition circulaire fluide
              </p>
            </div>
            <ThemeToggle />
          </div>

          <Separator />

          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-medium text-ink">Couleur d’accent</span>
            <div className="flex items-center justify-between px-1.5 py-1">
              {ACCENT_PRESETS.map((a) => {
                const active = (prefs.accent || '#FF007A').toLowerCase() === a.value.toLowerCase();
                return (
                  <button
                    key={a.value}
                    type="button"
                    aria-label={a.name}
                    onClick={() => void updatePrefs({ accent: a.value })}
                    className={`size-9 rounded-full cursor-pointer transition-transform active:scale-90 ${
                      active ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface scale-105' : ''
                    }`}
                    style={{ backgroundColor: a.value }}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Display */}
      <section className="flex flex-col gap-2">
        <span className="px-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
          Affichage des fichiers
        </span>
        <div className="rounded-[20px] border border-border-subtle bg-surface p-4 shadow-[var(--shadow-card)] flex flex-col gap-3.5">
          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-medium text-ink">Format des vignettes</span>
            <SegmentedControl
              layoutId="liko-card-aspect"
              value={prefs.card_aspect || '4:3'}
              refreshRate={refreshRate}
              onChange={(val) => void updatePrefs({ card_aspect: val })}
              options={[
                { value: '4:3', label: '4:3' },
                { value: '1:1', label: '1:1' },
                { value: '16:10', label: '16:10' },
              ]}
            />
          </div>

          <Separator />

          <SettingSwitch
            label="Afficher la taille"
            checked={prefs.show_size}
            onCheckedChange={(v) => void updatePrefs({ show_size: v })}
          />
          <SettingSwitch
            label="Afficher les pastilles catégories"
            checked={prefs.show_categories}
            onCheckedChange={(v) => void updatePrefs({ show_categories: v })}
          />
          <SettingSwitch
            label="Afficher les extensions"
            checked={prefs.show_extension}
            onCheckedChange={(v) => void updatePrefs({ show_extension: v })}
          />
          <SettingSwitch
            label="Afficher la date"
            checked={prefs.show_date}
            onCheckedChange={(v) => void updatePrefs({ show_date: v })}
          />
        </div>
      </section>

      {/* Cache & Account */}
      <section className="flex flex-col gap-2">
        <span className="px-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
          Cache & Compte
        </span>
        <div className="rounded-[20px] border border-border-subtle bg-surface p-4 shadow-[var(--shadow-card)] flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[14px] font-medium text-ink">Cache des vignettes</p>
              <p className="text-[12px] text-ink-secondary tabular-data">
                <AnimatedNumber
                  value={cacheStats.disk_bytes}
                  format={(n) => formatBytes(n)}
                  refreshRate={refreshRate}
                />{' '}
                / {cacheStats.limit_mb} Mo
              </p>
            </div>
            <Button size="sm" variant="secondary" disabled={clearing} onClick={() => void handleClearCache()}>
              <IconTrash size={15} />
              Vider
            </Button>
          </div>

          <Separator />

          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[14px] font-medium text-ink">Infomaniak kDrive</p>
              <p className="text-[12px] text-ink-secondary">Session active</p>
            </div>
            <Button size="sm" variant="destructive" onClick={() => void handleSignOut()}>
              <IconLogout size={15} />
              Déconnexion
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
});

function SettingSwitch({
  label,
  checked,
  onCheckedChange,
}: {
  label: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex min-h-[36px] items-center justify-between gap-3">
      <span className="text-[14px] font-medium text-ink">{label}</span>
      <Switch checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  );
}
