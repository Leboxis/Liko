import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { normalizeRefreshRate } from '@/lib/motion';
import { useDriveStore } from '@/stores/driveStore';
import type {
  FileTypeFilter,
  SortField,
  VideoOrientationFilter,
  VideoQualityFilter,
} from '@/stores/driveTypes';
import { usePrefsStore } from '@/stores/prefsStore';

interface MobileFilterBarProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const SORT_FIELDS: { value: SortField; label: string }[] = [
  { value: 'default', label: 'Défaut' },
  { value: 'last_modified_at', label: 'Date' },
  { value: 'name', label: 'Nom' },
  { value: 'size', label: 'Taille' },
];

const TYPE_FILTERS: { value: FileTypeFilter; label: string }[] = [
  { value: 'all', label: 'Tous' },
  { value: 'image', label: 'Images' },
  { value: 'video', label: 'Vidéos' },
  { value: 'dir', label: 'Dossiers' },
];

const ORIENTATION_FILTERS: { value: VideoOrientationFilter; label: string }[] = [
  { value: 'all', label: 'Toutes' },
  { value: 'landscape', label: 'Paysage' },
  { value: 'portrait', label: 'Portrait' },
  { value: 'square', label: 'Carré' },
];

const QUALITY_FILTERS: { value: VideoQualityFilter; label: string }[] = [
  { value: 'all', label: 'Toutes' },
  { value: 'hd', label: 'HD' },
  { value: '4k', label: '4K' },
];

export function MobileFilterBar({ open, onOpenChange }: MobileFilterBarProps) {
  const sortBy = useDriveStore((s) => s.sortBy);
  const sortDir = useDriveStore((s) => s.sortDir);
  const fileTypeFilter = useDriveStore((s) => s.fileTypeFilter);
  const videoOrientationFilter = useDriveStore((s) => s.videoOrientationFilter);
  const videoQualityFilter = useDriveStore((s) => s.videoQualityFilter);
  const setSort = useDriveStore((s) => s.setSort);
  const setFileTypeFilter = useDriveStore((s) => s.setFileTypeFilter);
  const setVideoOrientationFilter = useDriveStore((s) => s.setVideoOrientationFilter);
  const setVideoQualityFilter = useDriveStore((s) => s.setVideoQualityFilter);
  const resetFilters = useDriveStore((s) => s.resetFilters);
  const refreshRate = normalizeRefreshRate(usePrefsStore((s) => s.prefs.refresh_rate));

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Trier et filtrer</DrawerTitle>
        </DrawerHeader>
        <div className="flex flex-col gap-4 px-5 pb-6">
          <div className="flex flex-col gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
              Trier par
            </span>
            <SegmentedControl
              layoutId="liko-sort-field"
              options={SORT_FIELDS}
              value={sortBy}
              onChange={(f) => void setSort(f, sortDir)}
              refreshRate={refreshRate}
            />
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
              Ordre
            </span>
            <SegmentedControl
              layoutId="liko-sort-dir"
              options={[
                { value: 'desc', label: 'Décroissant' },
                { value: 'asc', label: 'Croissant' },
              ]}
              value={sortDir}
              onChange={(d) => void setSort(sortBy, d)}
              refreshRate={refreshRate}
            />
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
              Type de fichier
            </span>
            <SegmentedControl
              layoutId="liko-type-filter"
              options={TYPE_FILTERS}
              value={fileTypeFilter}
              onChange={(t) => void setFileTypeFilter(t)}
              refreshRate={refreshRate}
            />
          </div>

          {(fileTypeFilter === 'video' ||
            videoOrientationFilter !== 'all' ||
            videoQualityFilter !== 'all') && (
            <>
              <div className="flex flex-col gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                  Orientation vidéo
                </span>
                <SegmentedControl
                  layoutId="liko-orient-filter"
                  options={ORIENTATION_FILTERS}
                  value={videoOrientationFilter}
                  onChange={(o) => void setVideoOrientationFilter(o)}
                  refreshRate={refreshRate}
                />
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                  Qualité vidéo
                </span>
                <SegmentedControl
                  layoutId="liko-quality-filter"
                  options={QUALITY_FILTERS}
                  value={videoQualityFilter}
                  onChange={(q) => void setVideoQualityFilter(q)}
                  refreshRate={refreshRate}
                />
              </div>
            </>
          )}

          <div className="flex gap-2 pt-1">
            <Button
              variant="secondary"
              className="flex-1"
              onClick={() => {
                void resetFilters();
                onOpenChange(false);
              }}
            >
              Réinitialiser
            </Button>
            <Button variant="accent" className="flex-1" onClick={() => onOpenChange(false)}>
              Appliquer
            </Button>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
