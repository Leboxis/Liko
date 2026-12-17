import { useEffect, useState } from 'react';
import {
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconDeviceFloppy,
  IconDownload,
  IconEdit,
  IconFile,
  IconLoader2,
  IconStar,
  IconStarFilled,
  IconX,
} from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { classifyPreview, formatBytes } from '@/lib/format';
import { api, thumbUrl, type FileItem, type QuickLookInfo } from '@/lib/tauri';
import { useDriveStore } from '@/stores/driveStore';
import { VideoPlayer } from './VideoPlayer';

interface QuickLookModalProps {
  item: FileItem | null;
  items: FileItem[];
  onSelectId: (id: number | null) => void;
  onToggleFavorite: (item: FileItem) => void;
  onDownload: (item: FileItem) => void;
  onOpenExternal: (item: FileItem) => void;
}

export function QuickLookModal({
  item,
  items,
  onSelectId,
  onToggleFavorite,
  onDownload,
  onOpenExternal,
}: QuickLookModalProps) {
  const [info, setInfo] = useState<QuickLookInfo | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [textDraft, setTextDraft] = useState('');
  const [editingText, setEditingText] = useState(false);
  const [savingText, setSavingText] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [textError, setTextError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  const previewable = items.filter((i) => i.type !== 'dir');
  const idx = item ? previewable.findIndex((i) => i.id === item.id) : -1;
  const hasPrev = idx > 0;
  const hasNext = idx >= 0 && idx < previewable.length - 1;

  const kind = item ? classifyPreview(item.name, item.mime_type) : 'other';

  useEffect(() => {
    if (!item) return;
    setZoomed(false);
    setInfo(null);
    setTextContent(null);
    setTextDraft('');
    setEditingText(false);
    setSavedNotice(false);
    setTextError(null);
    setLoading(true);
    let active = true;

    if (kind === 'text') {
      void api
        .readTextPreview(item.id, item.size ?? 0)
        .then((res) => {
          if (active) {
            const content =
              res.content ?? (res.too_large ? 'Fichier trop volumineux pour l’aperçu.' : '');
            setTextContent(content);
            setTextDraft(content);
          }
        })
        .catch(() => {
          if (active) setTextContent('Impossible de lire cet aperçu texte.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else {
      void api
        .getQuicklookInfo(item.id)
        .then((res) => {
          if (active) setInfo(res);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoading(false);
        });
    }

    return () => {
      active = false;
    };
  }, [item, kind]);

  if (!item) return null;

  const goPrev = () => {
    if (hasPrev) onSelectId(previewable[idx - 1].id);
  };
  const goNext = () => {
    if (hasNext) onSelectId(previewable[idx + 1].id);
  };

  const handleSaveText = async () => {
    if (!item) return;
    setSavingText(true);
    setTextError(null);
    try {
      await api.saveTextFile(item.id, textDraft);
      setTextContent(textDraft);
      setEditingText(false);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 1800);
    } catch (err) {
      setTextError(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingText(false);
    }
  };

  if (kind === 'video') {
    return (
      <div className="fixed inset-0 z-50 bg-[#0B0B0D]">
        {loading && !info ? (
          <div className="flex size-full items-center justify-center text-white">
            <IconLoader2 size={28} className="animate-spin" />
          </div>
        ) : (
          <VideoPlayer
            src={info?.media_url || ''}
            poster={thumbUrl(item.id, false)}
            title={item.name}
            mimeType={item.mime_type}
            isFavorite={Boolean(item.is_favorite)}
            onToggleFavorite={() => onToggleFavorite(item)}
            onClose={() => onSelectId(null)}
            onDownload={() => onDownload(item)}
            onOpenExternal={() => onOpenExternal(item)}
            onPrev={goPrev}
            onNext={goNext}
            hasPrev={hasPrev}
            hasNext={hasNext}
            onMetadata={(meta) => {
              const duration = meta.duration > 0 ? meta.duration : null;
              const width = meta.width > 0 ? meta.width : null;
              const height = meta.height > 0 ? meta.height : null;
              if (width == null || height == null) return;
              useDriveStore.getState().applyVideoMeta(item.id, {
                duration_secs: duration,
                width,
                height,
              });
              void api.saveVideoMetadata(item.id, duration, width, height).catch(() => {});
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#0B0B0D] text-white safe-top safe-bottom">
      <div className="flex h-[54px] shrink-0 items-center justify-between gap-2 px-3 border-b border-white/10">
        <button
          type="button"
          aria-label="Fermer"
          onClick={() => onSelectId(null)}
          className="flex size-10 items-center justify-center rounded-full bg-white/10 text-white active:scale-90 cursor-pointer"
        >
          <IconX size={19} />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <p className="truncate text-[13.5px] font-medium text-white">{item.name}</p>
          <p className="text-[11px] text-white/60 tabular-data">{formatBytes(item.size)}</p>
        </div>
        <div className="flex items-center gap-1.5">
          {kind === 'text' && textContent != null && (
            editingText ? (
              <button
                type="button"
                aria-label="Enregistrer le fichier"
                disabled={savingText}
                onClick={() => void handleSaveText()}
                className="flex h-10 items-center gap-1 rounded-full bg-[var(--user-accent)] px-3 text-[12.5px] font-semibold text-white active:scale-95 cursor-pointer disabled:opacity-50"
              >
                <IconDeviceFloppy size={16} />
                {savingText ? '…' : 'Enregistrer'}
              </button>
            ) : (
              <button
                type="button"
                aria-label="Modifier le fichier"
                onClick={() => {
                  setTextDraft(textContent);
                  setEditingText(true);
                }}
                className="flex size-10 items-center justify-center rounded-full bg-white/10 text-white active:scale-90 cursor-pointer"
              >
                {savedNotice ? <IconCheck size={18} className="text-emerald-400" /> : <IconEdit size={18} />}
              </button>
            )
          )}
          <button
            type="button"
            aria-label={item.is_favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
            onClick={() => onToggleFavorite(item)}
            className="flex size-10 items-center justify-center rounded-full bg-white/10 text-white cursor-pointer"
          >
            {item.is_favorite ? (
              <IconStarFilled size={18} className="text-[#FBBF24]" />
            ) : (
              <IconStar size={18} />
            )}
          </button>
          <button
            type="button"
            aria-label="Télécharger"
            onClick={() => onDownload(item)}
            className="flex size-10 items-center justify-center rounded-full bg-white/10 text-white cursor-pointer"
          >
            <IconDownload size={18} />
          </button>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-3">
        {loading ? (
          <IconLoader2 size={28} className="animate-spin text-white/70" />
        ) : kind === 'image' && info ? (
          <img
            src={info.preview_url || info.media_url}
            alt={item.name}
            onDoubleClick={() => setZoomed((z) => !z)}
            className={`max-h-full max-w-full object-contain transition-transform duration-200 ${
              zoomed ? 'scale-[2.1]' : 'scale-100'
            }`}
          />
        ) : kind === 'text' && textContent != null ? (
          <div className="flex size-full flex-col gap-2">
            {textError && (
              <p className="rounded-[12px] bg-[#EF4444]/20 px-3 py-1.5 text-[12px] text-[#FCA5A5]">
                {textError}
              </p>
            )}
            {editingText ? (
              <textarea
                aria-label="Éditeur de texte"
                value={textDraft}
                onChange={(e) => setTextDraft(e.target.value)}
                className="scroll-contain size-full flex-1 resize-none rounded-[14px] border border-white/15 bg-[#18181A] p-4 text-[16px] leading-relaxed text-[#F4F4F6] font-mono outline-none focus:border-[var(--user-accent)]"
              />
            ) : (
              <pre className="scroll-contain size-full flex-1 rounded-[14px] bg-[#18181A] p-4 text-[12.5px] leading-relaxed text-[#F4F4F6] whitespace-pre-wrap break-words font-mono">
                {textContent}
              </pre>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 text-center">
            <IconFile size={40} className="text-white/50" />
            <p className="text-[14px] text-white/80">Aperçu non disponible pour ce fichier.</p>
            <Button variant="accent" onClick={() => onDownload(item)}>
              <IconDownload size={16} />
              Télécharger
            </Button>
          </div>
        )}

        {hasPrev && (
          <button
            type="button"
            aria-label="Précédent"
            onClick={goPrev}
            className="absolute left-3 top-1/2 -translate-y-1/2 flex size-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md cursor-pointer"
          >
            <IconChevronLeft size={20} />
          </button>
        )}
        {hasNext && (
          <button
            type="button"
            aria-label="Suivant"
            onClick={goNext}
            className="absolute right-3 top-1/2 -translate-y-1/2 flex size-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md cursor-pointer"
          >
            <IconChevronRight size={20} />
          </button>
        )}
      </div>
    </div>
  );
}
