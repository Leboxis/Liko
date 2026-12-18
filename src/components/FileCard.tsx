import { memo, useLayoutEffect, useRef, useState } from 'react';
import {
  IconCheck,
  IconDotsVertical,
  IconFile,
  IconFileCode,
  IconFileMusic,
  IconFileText,
  IconFileTypePdf,
  IconFolderFilled,
  IconMovie,
  IconPhoto,
  IconPlayerPlayFilled,
  IconStarFilled,
} from '@tabler/icons-react';
import { classifyPreview, formatBytes, getExtension } from '@/lib/format';
import { thumbUrl, type Category, type FileItem, type VideoMeta } from '@/lib/tauri';
import { cn } from '@/lib/utils';

interface FileCardProps {
  item: FileItem;
  categoryMap: Map<number, Category>;
  videoMeta?: VideoMeta;
  inTrash?: boolean;
  showSize?: boolean;
  showCategories?: boolean;
  showExtension?: boolean;
  aspect?: string;
  thumbSize?: number;
  priority?: boolean;
  selecting?: boolean;
  selected?: boolean;
  onOpen: (item: FileItem) => void;
  onOpenActions: (item: FileItem) => void;
  onToggleSelect?: (id: number) => void;
  onIntent?: (id: number) => void;
}

export function FileTypeIcon({ item, size = 30 }: { item: FileItem; size?: number }) {
  if (item.type === 'dir') {
    return (
      <IconFolderFilled
        size={size + 14}
        style={{ color: item.color || 'var(--user-accent)' }}
      />
    );
  }
  const kind = classifyPreview(item.name, item.mime_type);
  switch (kind) {
    case 'image':
      return <IconPhoto size={size} stroke={1.5} style={{ color: 'var(--accent-blue)' }} />;
    case 'pdf':
      return <IconFileTypePdf size={size} stroke={1.5} style={{ color: 'var(--accent-pink)' }} />;
    case 'video':
      return <IconMovie size={size} stroke={1.5} style={{ color: 'var(--accent-purple)' }} />;
    case 'audio':
      return <IconFileMusic size={size} stroke={1.5} style={{ color: 'var(--accent-orange)' }} />;
    case 'text': {
      const ext = getExtension(item.name);
      return ['ts', 'tsx', 'js', 'jsx', 'rs', 'json', 'py', 'html', 'css'].includes(ext) ? (
        <IconFileCode size={size} stroke={1.5} style={{ color: 'var(--accent-emerald)' }} />
      ) : (
        <IconFileText size={size} stroke={1.5} className="text-ink-muted" />
      );
    }
    default:
      return <IconFile size={size} stroke={1.5} className="text-ink-muted" />;
  }
}

function formatVideoDuration(secs?: number | null): string | null {
  if (secs == null || !Number.isFinite(secs) || secs <= 0) return null;
  const total = Math.round(secs);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function videoQualityLabel(meta?: VideoMeta): '4K' | 'HD' | null {
  if (!meta?.width || !meta?.height) return null;
  const longSide = Math.max(meta.width, meta.height);
  const shortSide = Math.min(meta.width, meta.height);
  if (longSide >= 3840 || shortSide >= 2160) return '4K';
  if (longSide >= 1280 || shortSide >= 720) return 'HD';
  return null;
}

export const FileCard = memo(function FileCard({
  item,
  categoryMap,
  videoMeta,
  inTrash = false,
  showSize = true,
  showCategories = true,
  showExtension = false,
  aspect = '4:3',
  thumbSize = 400,
  priority = false,
  selecting = false,
  selected = false,
  onOpen,
  onOpenActions,
  onToggleSelect,
  onIntent,
}: FileCardProps) {
  const imgRef = useRef<HTMLImageElement>(null);
  const longPressTimer = useRef<number | null>(null);
  const longPressed = useRef(false);
  const pressOrigin = useRef<{ x: number; y: number } | null>(null);
  const [imgErr, setImgErr] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);

  useLayoutEffect(() => {
    setImgErr(false);
    const el = imgRef.current;
    setImgLoaded(Boolean(el && el.complete && el.naturalWidth > 0));
  }, [item.id, item.has_thumbnail, inTrash]);

  const isDir = item.type === 'dir';
  const ext = !isDir ? getExtension(item.name) : '';
  const kind = !isDir ? classifyPreview(item.name, item.mime_type) : 'other';
  const isImage = kind === 'image';
  const shouldAttemptThumb =
    !isDir && (item.has_thumbnail || isImage || kind === 'video' || kind === 'pdf');

  const resolvedCats: Category[] = [];
  if (showCategories && item.categories?.length) {
    for (const ref of item.categories) {
      const categoryId = ref.category_id ?? ref.id;
      if (categoryId == null) continue;
      const cat = categoryMap.get(categoryId);
      if (cat) {
        resolvedCats.push(cat);
        if (resolvedCats.length >= 1) break;
      }
    }
  }

  const aspectClass =
    aspect === '1:1' ? 'aspect-square' : aspect === '16:10' ? 'aspect-[16/10]' : 'aspect-[4/3]';

  const clearTimer = () => {
    if (longPressTimer.current != null) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  const quality = kind === 'video' ? videoQualityLabel(videoMeta) : null;
  const dur = kind === 'video' ? formatVideoDuration(videoMeta?.duration_secs) : null;

  return (
    <div
      role="button"
      tabIndex={0}
      onPointerDown={(e) => {
        longPressed.current = false;
        clearTimer();
        pressOrigin.current = { x: e.clientX, y: e.clientY };
        if (item.type === 'dir') onIntent?.(item.id);
        longPressTimer.current = window.setTimeout(() => {
          longPressed.current = true;
          pressOrigin.current = null;
          onOpenActions(item);
        }, 420);
      }}
      onPointerUp={() => {
        clearTimer();
        pressOrigin.current = null;
      }}
      onPointerCancel={() => {
        clearTimer();
        pressOrigin.current = null;
      }}
      onPointerMove={(e) => {
        const origin = pressOrigin.current;
        if (!origin) return;
        if (Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > 10) {
          clearTimer();
          pressOrigin.current = null;
        }
      }}
      onClick={() => {
        if (longPressed.current) return;
        if (selecting && onToggleSelect) {
          onToggleSelect(item.id);
          return;
        }
        onOpen(item);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (selecting && onToggleSelect) onToggleSelect(item.id);
          else onOpen(item);
        }
      }}
      className={cn(
        'liko-card liko-glass-card group relative flex h-full flex-col overflow-hidden rounded-xl border p-2.5 transition-[background-color,border-color,transform] duration-[90ms] active:scale-[0.97] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--user-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-canvas min-w-0',
        selected ? '[--glass-bg:var(--bg-surface-active)] [--glass-border:var(--user-accent)]' : '',
      )}
    >
      <div
        className={cn(
          'relative flex w-full shrink-0 items-center justify-center overflow-hidden rounded-sm bg-[var(--bg-glass-inset)]',
          aspectClass,
        )}
      >
        {isDir ? (
          <IconFolderFilled
            size={54}
            style={{ color: item.color || 'var(--user-accent)' }}
          />
        ) : shouldAttemptThumb && !imgErr ? (
          <img
            ref={imgRef}
            src={thumbUrl(item.id, isImage, inTrash, thumbSize)}
            alt={item.name}
            loading={priority ? 'eager' : 'lazy'}
            fetchPriority={priority ? 'high' : 'auto'}
            decoding="async"
            onLoad={() => setImgLoaded(true)}
            onError={() => setImgErr(true)}
            className={cn(
              'size-full object-cover transition-opacity duration-150',
              imgLoaded ? 'opacity-100' : 'opacity-0',
            )}
          />
        ) : (
          <FileTypeIcon item={item} size={30} />
        )}

        {kind === 'video' && (
          <span className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex size-8 items-center justify-center rounded-full bg-black/22 text-white/60">
            <IconPlayerPlayFilled size={14} />
          </span>
        )}

        {item.is_favorite && (
          <span className="pointer-events-none absolute left-1.5 top-1.5 flex items-center justify-center text-[var(--star-media)] drop-shadow-[0_1px_3px_rgba(0,0,0,0.65)]">
            <IconStarFilled size={13} />
          </span>
        )}

        {selecting ? (
          <span
            className={cn(
              'absolute right-1.5 top-1.5 flex size-6 items-center justify-center rounded-full border transition-colors',
              selected
                ? 'border-transparent bg-[var(--user-accent)] text-white'
                : 'border-white/70 bg-black/35 text-transparent',
            )}
          >
            <IconCheck size={14} stroke={2.5} />
          </span>
        ) : (
          <button
            type="button"
            aria-label={`Actions pour ${item.name}`}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onOpenActions(item);
            }}
            className="hit-target focus-ring absolute right-0.5 top-0.5 flex size-9 items-center justify-center rounded-full text-ink-secondary/80 drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)] active:scale-[0.9] transition-transform duration-[90ms] cursor-pointer"
          >
            <IconDotsVertical size={16} />
          </button>
        )}

        {showExtension && ext && resolvedCats.length === 0 && (
          <span className="pointer-events-none absolute bottom-1 left-1 px-1 py-[1px] rounded-[4px] bg-canvas/85 text-[9.5px] font-semibold uppercase tracking-[0.04em] text-ink-secondary">
            {ext}
          </span>
        )}

        {showCategories && resolvedCats.length > 0 && (
          <div className="pointer-events-none absolute bottom-1 left-1 max-w-[58%] flex flex-nowrap items-center gap-0.5 overflow-hidden">
            {resolvedCats.map((cat) => (
              <span
                key={cat.id}
                className="px-1.5 py-[1px] rounded-full text-[9.5px] leading-[12px] font-medium truncate min-w-0 bg-black/65 text-white"
                style={{
                  borderLeft: `2px solid ${cat.color || 'var(--user-accent)'}`,
                }}
              >
                {cat.name}
              </span>
            ))}
          </div>
        )}

        {(quality || dur) && (
          <span className="pointer-events-none absolute bottom-1.5 right-1.5 px-1.5 py-[2px] rounded-[5px] bg-black/70 text-[10px] font-medium tabular-data text-white/95 flex items-center gap-0.5 leading-tight">
            {quality && <span className="font-bold">{quality}</span>}
            {quality && dur && <span className="opacity-45">·</span>}
            {dur && <span>{dur}</span>}
          </span>
        )}
      </div>

      <div className="px-1 pt-2 pb-0.5 min-w-0 text-center">
        <div className="text-[13px] font-medium text-ink truncate leading-[1.25]" title={item.name}>
          {item.name}
        </div>
        {showSize && (
          <div
            data-testid="file-card-size"
            aria-hidden={isDir ? true : undefined}
            className="mt-0.5 text-[11px] leading-[1.2] text-ink-muted tabular-data truncate text-center"
          >
            {!isDir ? formatBytes(item.size) : '\u00A0'}
          </div>
        )}
      </div>
    </div>
  );
});
