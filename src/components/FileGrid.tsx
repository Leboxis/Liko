import { memo, useEffect, useMemo, useRef } from 'react';
import { IconClock, IconFolderOff, IconRefresh, IconSearch, IconStar, IconTrash } from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { Category, FileItem, VideoMeta } from '@/lib/tauri';
import { FileCard } from './FileCard';

interface FileGridProps {
  items: FileItem[];
  categories: Category[];
  videoMeta?: Record<number, VideoMeta>;
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  inTrash?: boolean;
  showSize?: boolean;
  showCategories?: boolean;
  showExtension?: boolean;
  aspect?: string;
  selecting?: boolean;
  selectedIds?: Set<number>;
  emptyLabel?: string;
  emptyKind?: 'drive' | 'favorites' | 'trash' | 'recents' | 'search';
  onOpen: (item: FileItem) => void;
  onOpenActions: (item: FileItem) => void;
  onToggleSelect?: (id: number) => void;
  onEndReached?: () => void;
  onRefresh?: () => void;
}

export const FileGrid = memo(function FileGrid({
  items,
  categories,
  videoMeta,
  loading,
  loadingMore,
  hasMore,
  inTrash = false,
  showSize = true,
  showCategories = true,
  showExtension = false,
  aspect = '4:3',
  selecting = false,
  selectedIds,
  emptyLabel = 'Aucun élément ici',
  emptyKind = 'drive',
  onOpen,
  onOpenActions,
  onToggleSelect,
  onEndReached,
  onRefresh,
}: FileGridProps) {
  const sentinelRef = useRef<HTMLDivElement>(null);
  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );

  useEffect(() => {
    if (!hasMore || !onEndReached || !sentinelRef.current) return;
    if (typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) onEndReached();
      },
      { rootMargin: '240px' },
    );
    obs.observe(sentinelRef.current);
    return () => obs.disconnect();
  }, [hasMore, onEndReached, items.length]);

  if (loading && items.length === 0) {
    return (
      <div className="grid grid-cols-3 gap-2.5 px-3 pt-3 pb-28">
        {Array.from({ length: 9 }).map((_, idx) => (
          <div key={idx} className="flex flex-col gap-1">
            <Skeleton className="aspect-[5/6] w-full rounded-[14px]" />
            <Skeleton className="mx-auto h-3 w-4/5 rounded-[5px]" />
          </div>
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    const EmptyIcon =
      emptyKind === 'favorites'
        ? IconStar
        : emptyKind === 'trash'
          ? IconTrash
          : emptyKind === 'recents'
            ? IconClock
            : emptyKind === 'search'
              ? IconSearch
              : IconFolderOff;
    return (
      <div className="flex min-h-[56dvh] flex-1 flex-col items-center justify-center gap-3 px-6 pb-24 text-center">
        <div className="flex size-14 items-center justify-center rounded-[18px] bg-tray border border-border-subtle text-ink-secondary">
          <EmptyIcon size={26} stroke={1.65} />
        </div>
        <p className="text-[14px] font-medium text-ink-secondary">{emptyLabel}</p>
        {onRefresh && (
          <Button variant="secondary" size="sm" onClick={onRefresh}>
            <IconRefresh size={15} />
            Actualiser
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="px-3 pt-3 pb-28">
      <div data-testid="file-grid-cols" className="grid grid-cols-3 gap-2.5 auto-rows-fr">
        {items.map((item) => (
          <FileCard
            key={item.id}
            item={item}
            categoryMap={categoryMap}
            videoMeta={videoMeta?.[item.id]}
            inTrash={inTrash}
            showSize={showSize}
            showCategories={showCategories}
            showExtension={showExtension}
            aspect={aspect}
            selecting={selecting}
            selected={Boolean(selectedIds?.has(item.id))}
            onOpen={onOpen}
            onOpenActions={onOpenActions}
            onToggleSelect={onToggleSelect}
          />
        ))}
      </div>
      {hasMore && (
        <div ref={sentinelRef} className="flex justify-center py-4">
          {loadingMore && <Skeleton className="h-8 w-28 rounded-full" />}
        </div>
      )}
    </div>
  );
});
