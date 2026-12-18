import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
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
  thumbSize?: number;
  selecting?: boolean;
  selectedIds?: Set<number>;
  emptyLabel?: string;
  emptyKind?: 'drive' | 'favorites' | 'trash' | 'recents' | 'search';
  onOpen: (item: FileItem) => void;
  onOpenActions: (item: FileItem) => void;
  onToggleSelect?: (id: number) => void;
  onEndReached?: () => void;
  onPrefetch?: (id: number) => void;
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
  thumbSize = 400,
  selecting = false,
  selectedIds,
  emptyLabel = 'Aucun élément ici',
  emptyKind = 'drive',
  onOpen,
  onOpenActions,
  onToggleSelect,
  onEndReached,
  onPrefetch,
  onRefresh,
}: FileGridProps) {
  const sentinelRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [scrollParent, setScrollParent] = useState<HTMLElement | null>(null);
  const [virtualReady, setVirtualReady] = useState(false);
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

  useEffect(() => {
    const parent = rootRef.current?.closest('.scroll-contain');
    if (!(parent instanceof HTMLElement)) return;
    setScrollParent(parent);
    setVirtualReady(parent.clientHeight > 0);
  }, []);

  const columns = 2;
  const rowCount = Math.ceil(items.length / columns);
  const estimateRow = aspect === '1:1' ? 230 : aspect === '16:10' ? 170 : 190;
  const skeletonAspect =
    aspect === '1:1' ? 'aspect-square' : aspect === '16:10' ? 'aspect-[16/10]' : 'aspect-[4/3]';
  const rowVirtualizer = useVirtualizer({
    count: virtualReady ? rowCount : 0,
    getScrollElement: () => scrollParent,
    estimateSize: () => estimateRow,
    overscan: 4,
  });

  if (loading && items.length === 0) {
    return (
      <div className="grid grid-cols-2 gap-3 px-3 pt-3 pb-28">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="flex flex-col gap-1.5">
            <Skeleton className={`${skeletonAspect} w-full rounded-squircle`} />
            <Skeleton className="mx-auto h-4 w-4/5 rounded-[5px]" />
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
        <div className="flex size-14 items-center justify-center rounded-md bg-tray border border-border-subtle text-ink-secondary">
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

  const renderCard = (item: FileItem, index: number) => (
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
      thumbSize={thumbSize}
      priority={index < columns * 2}
      selecting={selecting}
      selected={Boolean(selectedIds?.has(item.id))}
      onOpen={onOpen}
      onOpenActions={onOpenActions}
      onToggleSelect={onToggleSelect}
      onIntent={onPrefetch}
    />
  );

  return (
    <div ref={rootRef} className="px-3 pt-3 pb-28">
      {virtualReady ? (
        <div style={{ height: rowVirtualizer.getTotalSize(), position: 'relative', width: '100%' }}>
          {rowVirtualizer.getVirtualItems().map((virtualRow) => {
            const start = virtualRow.index * columns;
            return (
              <div
                key={virtualRow.key}
                ref={rowVirtualizer.measureElement}
                data-index={virtualRow.index}
                data-testid="file-grid-row"
                className="absolute inset-x-0 top-0 grid grid-cols-2 gap-3 px-0 pb-3"
                style={{ transform: `translateY(${virtualRow.start}px)` }}
              >
                {items.slice(start, start + columns).map((item, offset) => renderCard(item, start + offset))}
              </div>
            );
          })}
        </div>
      ) : (
        <div data-testid="file-grid-cols" className="grid grid-cols-2 gap-3 auto-rows-fr">
          {items.map((item, index) => renderCard(item, index))}
        </div>
      )}
      {hasMore && (
        <div ref={sentinelRef} className="flex justify-center py-4">
          {loadingMore && <Skeleton className="h-8 w-28 rounded-full" />}
        </div>
      )}
    </div>
  );
});
