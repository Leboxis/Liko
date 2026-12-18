import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  IconCheck,
  IconClock,
  IconDotsVertical,
  IconFolderOff,
  IconRefresh,
  IconSearch,
  IconStar,
  IconStarFilled,
  IconTrash,
} from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { classifyPreview, formatBytes } from '@/lib/format';
import { thumbUrl, type Category, type FileItem } from '@/lib/tauri';
import { FileTypeIcon } from './FileCard';

interface FileListProps {
  items: FileItem[];
  categories: Category[];
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  inTrash?: boolean;
  showSize?: boolean;
  showCategories?: boolean;
  selecting?: boolean;
  selectedIds?: Set<number>;
  emptyLabel?: string;
  emptyKind?: 'drive' | 'favorites' | 'trash' | 'recents' | 'search';
  thumbSize?: number;
  onOpen: (item: FileItem) => void;
  onOpenActions: (item: FileItem) => void;
  onToggleSelect?: (id: number) => void;
  onEndReached?: () => void;
  onPrefetch?: (id: number) => void;
  onRefresh?: () => void;
}

export const FileList = memo(function FileList({
  items,
  categories,
  loading,
  loadingMore,
  hasMore,
  inTrash = false,
  showSize = true,
  showCategories = true,
  selecting = false,
  selectedIds,
  emptyLabel = 'Aucun élément ici',
  emptyKind = 'drive',
  thumbSize = 200,
  onOpen,
  onOpenActions,
  onToggleSelect,
  onEndReached,
  onPrefetch,
  onRefresh,
}: FileListProps) {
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

  const rowVirtualizer = useVirtualizer({
    count: virtualReady ? items.length : 0,
    getScrollElement: () => scrollParent,
    estimateSize: () => 68,
    overscan: 6,
  });

  const renderRow = (item: FileItem) => {
      const isDir = item.type === 'dir';
      const kind = classifyPreview(item.name, item.mime_type);
      const hasThumb = !isDir && (item.has_thumbnail || kind === 'image' || kind === 'video');
      const itemCats = showCategories
        ? (item.categories ?? [])
            .map((ref) => {
              const categoryId = ref.category_id ?? ref.id;
              return categoryId != null ? categoryMap.get(categoryId) : undefined;
            })
            .filter((c): c is Category => Boolean(c))
            .slice(0, 2)
        : [];

      const isSelected = Boolean(selectedIds?.has(item.id));
      return (
        <div
          key={item.id}
          role="button"
          tabIndex={0}
          onClick={() => {
            if (selecting && onToggleSelect) onToggleSelect(item.id);
            else onOpen(item);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              if (selecting && onToggleSelect) onToggleSelect(item.id);
              else onOpen(item);
            }
          }}
          className={`liko-list-row liko-glass flex min-h-[60px] min-w-0 items-center gap-3 rounded-squircle border px-2.5 py-2 active:scale-[0.985] transition-transform duration-[90ms] cursor-pointer focus-ring ${
            isSelected ? 'border-[var(--user-accent)] [--glass-bg:var(--bg-surface-active)]' : 'border-border-subtle'
          }`}
        >
          <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-control bg-tray">
            {hasThumb ? (
              <img
                src={thumbUrl(item.id, kind === 'image', inTrash, thumbSize)}
                alt={item.name}
                loading="lazy"
                decoding="async"
                className="size-full object-cover"
              />
            ) : (
              <FileTypeIcon item={item} size={22} />
            )}
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="truncate text-[14px] font-medium text-ink">{item.name}</span>
              {item.is_favorite && (
                <IconStarFilled size={12} className="shrink-0 text-star" />
              )}
            </div>
            <div className="flex items-center gap-2 min-w-0">
              {showSize && !isDir && (
                <span className="text-[12px] text-ink-secondary tabular-data">
                  {formatBytes(item.size)}
                </span>
              )}
              {itemCats.map((c) => (
                <span
                  key={c.id}
                  className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium bg-tray text-ink-secondary truncate max-w-[90px]"
                >
                  <span
                    className="size-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: c.color || 'var(--accent-blue)' }}
                  />
                  <span className="truncate">{c.name}</span>
                </span>
              ))}
            </div>
          </div>

          {selecting ? (
            <span
              className={`flex size-7 shrink-0 items-center justify-center rounded-full border transition-colors ${
                isSelected
                  ? 'border-transparent bg-[var(--user-accent)] text-white'
                  : 'border-border-default bg-tray text-transparent'
              }`}
            >
              <IconCheck size={16} stroke={2.5} />
            </span>
          ) : (
            <button
              type="button"
              aria-label={`Actions pour ${item.name}`}
              onClick={(e) => {
                e.stopPropagation();
                onOpenActions(item);
              }}
              className="hit-target focus-ring flex size-11 shrink-0 items-center justify-center rounded-full text-ink-secondary active:bg-surface-hover cursor-pointer"
            >
              <IconDotsVertical size={20} />
            </button>
          )}
        </div>
      );
  };

  if (loading && items.length === 0) {
    return (
      <div className="flex flex-col gap-2 px-3 pt-3 pb-28">
        {Array.from({ length: 8 }).map((_, idx) => (
          <Skeleton key={idx} className="h-[60px] w-full rounded-squircle" />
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

  if (virtualReady) {
    return (
      <div ref={rootRef} className="px-3 pt-3 pb-28">
        <div style={{ height: rowVirtualizer.getTotalSize(), position: 'relative', width: '100%' }}>
          {rowVirtualizer.getVirtualItems().map((virtualRow) => (
            <div
              key={virtualRow.key}
              ref={rowVirtualizer.measureElement}
              data-index={virtualRow.index}
              data-testid="file-list-row"
              className="absolute inset-x-0 top-0 pb-1.5"
              style={{ transform: `translateY(${virtualRow.start}px)` }}
            >
              {renderRow(items[virtualRow.index])}
            </div>
          ))}
        </div>
        {hasMore && (
          <div ref={sentinelRef} className="flex justify-center py-4">
            {loadingMore && <Skeleton className="h-8 w-28 rounded-full" />}
          </div>
        )}
      </div>
    );
  }

  return (
    <div ref={rootRef} className="flex flex-col gap-1.5 px-3 pt-3 pb-28">
      {items.map((item) => renderRow(item))}
      {hasMore && (
        <div ref={sentinelRef} className="flex justify-center py-4">
          {loadingMore && <Skeleton className="h-8 w-28 rounded-full" />}
        </div>
      )}
    </div>
  );
});
