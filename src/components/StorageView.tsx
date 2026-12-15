import { useEffect, useState } from 'react';
import { IconRefresh } from '@tabler/icons-react';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { formatBytes } from '@/lib/format';
import { normalizeRefreshRate } from '@/lib/motion';
import { api, type FileItem, type StorageAnalytics } from '@/lib/tauri';
import { useDriveStore } from '@/stores/driveStore';
import { usePrefsStore } from '@/stores/prefsStore';

const CATEGORY_COLORS: Record<string, string> = {
  video: '#5A0EF4',
  image: '#008AFD',
  audio: '#E85D22',
  document: '#10B981',
  archive: '#F59E0B',
  other: '#9A9BA3',
};

const CATEGORY_LABELS: Record<string, string> = {
  video: 'Vidéos',
  image: 'Images',
  audio: 'Audio',
  document: 'Documents',
  archive: 'Archives',
  other: 'Autres',
};

export function StorageView({ onOpenItem }: { onOpenItem: (item: FileItem) => void }) {
  const driveInfo = useDriveStore((s) => s.driveInfo);
  const refreshRate = normalizeRefreshRate(usePrefsStore((s) => s.prefs.refresh_rate));
  const [data, setData] = useState<StorageAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getStorageAnalytics();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const used = driveInfo?.used_size ?? data?.used_size ?? data?.analyzed_bytes ?? 0;
  const total = driveInfo?.size ?? data?.drive_size ?? 0;
  const pct = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0;
  const largestFiles = data
    ? data.categories
        .flatMap((c) => c.top_files)
        .sort((a, b) => (b.size ?? 0) - (a.size ?? 0))
        .slice(0, 8)
    : [];

  return (
    <div className="flex flex-col gap-4 px-3 pt-3 pb-28">
      <section className="rounded-[20px] border border-border-subtle bg-surface p-4 shadow-[var(--shadow-card)]">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
            Quota kDrive
          </span>
          <Button
            size="icon-sm"
            variant="secondary"
            aria-label="Actualiser le stockage"
            onClick={() => void load()}
          >
            <IconRefresh size={16} />
          </Button>
        </div>

        <div className="mt-1 flex items-baseline gap-2">
          <span className="text-[28px] font-semibold tracking-[-0.03em] text-ink">
            <AnimatedNumber value={pct} format={(n) => `${Math.round(n)}%`} refreshRate={refreshRate} />
          </span>
          <span className="text-[13px] text-ink-secondary tabular-data">
            {formatBytes(used)} sur {total > 0 ? formatBytes(total) : '—'}
          </span>
        </div>

        {data && data.analyzed_bytes > 0 ? (
          <div className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-tray border border-border-subtle">
            {data.categories.map((cat) => {
              const share = (cat.total_bytes / data.analyzed_bytes) * 100;
              if (share <= 0) return null;
              return (
                <div
                  key={cat.key}
                  style={{
                    width: `${Math.max(2, share)}%`,
                    backgroundColor: cat.color || CATEGORY_COLORS[cat.key] || '#9A9BA3',
                  }}
                />
              );
            })}
          </div>
        ) : (
          <Progress value={pct} className="mt-3" />
        )}
      </section>

      {loading && !data ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-24 w-full rounded-[16px]" />
          <Skeleton className="h-24 w-full rounded-[16px]" />
        </div>
      ) : error ? (
        <div className="flex flex-col gap-3 rounded-[16px] border border-[#EF4444]/30 bg-surface p-4 text-[13px] text-[#EF4444]">
          <span>
            {error.includes("reading 'invoke'")
              ? 'Backend Tauri inactif : ouvre Liko dans la fenêtre native.'
              : error}
          </span>
          <Button size="sm" variant="secondary" className="self-start" onClick={() => void load()}>
            <IconRefresh size={14} />
            Réessayer
          </Button>
        </div>
      ) : data ? (
        <>
          <section className="rounded-[20px] border border-border-subtle bg-surface p-4 shadow-[var(--shadow-card)]">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
              Répartition par type
            </span>
            <div className="mt-3 flex flex-col gap-3">
              {data.categories.map((cat) => {
                const share =
                  data.analyzed_bytes > 0
                    ? Math.round((cat.total_bytes / data.analyzed_bytes) * 100)
                    : 0;
                const color = cat.color || CATEGORY_COLORS[cat.key] || '#9A9BA3';
                return (
                  <div key={cat.key} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[13px]">
                      <span className="flex items-center gap-2 font-medium text-ink">
                        <span className="size-2.5 rounded-full" style={{ backgroundColor: color }} />
                        {cat.label || CATEGORY_LABELS[cat.key] || cat.key}
                      </span>
                      <span className="text-ink-secondary tabular-data">
                        {formatBytes(cat.total_bytes)} · {cat.file_count}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-tray">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${Math.max(2, share)}%`, backgroundColor: color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {largestFiles.length > 0 && (
            <section className="rounded-[20px] border border-border-subtle bg-surface p-4 shadow-[var(--shadow-card)]">
              <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                Fichiers les plus volumineux
              </span>
              <div className="mt-2.5 flex flex-col gap-1.5">
                {largestFiles.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onOpenItem(f)}
                    className="flex min-h-[44px] items-center justify-between gap-2 rounded-[10px] px-2.5 py-1.5 text-left active:bg-surface-hover cursor-pointer"
                  >
                    <span className="truncate text-[13.5px] font-medium text-ink">{f.name}</span>
                    <span className="shrink-0 text-[12px] font-semibold text-ink-secondary tabular-data">
                      {formatBytes(f.size)}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </>
      ) : null}
    </div>
  );
}
