import { useEffect, useState } from 'react';
import {
  IconArrowLeft,
  IconCheckbox,
  IconChevronDown,
  IconChevronUp,
  IconCopy,
  IconDownload,
  IconEdit,
  IconEye,
  IconFolderShare,
  IconPalette,
  IconPin,
  IconPinnedOff,
  IconRestore,
  IconStar,
  IconStarFilled,
  IconTag,
  IconTrash,
  IconTrashX,
} from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { Separator } from '@/components/ui/separator';
import { classifyPreview, formatBytes } from '@/lib/format';
import { thumbUrl, type Category, type FileItem } from '@/lib/tauri';
import { FileTypeIcon } from './FileCard';

interface MobileActionSheetProps {
  item: FileItem | null;
  categories: Category[];
  inTrash?: boolean;
  isPinned?: boolean;
  onClose: () => void;
  onOpen: (item: FileItem) => void;
  onSelectItem?: (item: FileItem) => void;
  onTogglePin?: (item: FileItem) => void;
  onToggleFavorite: (item: FileItem) => void;
  onToggleCategory: (item: FileItem, categoryId: number, assigned: boolean) => void;
  onRename: (item: FileItem) => void;
  onFolderColor: (item: FileItem) => void;
  onMove: (item: FileItem) => void;
  onCopy: (item: FileItem) => void;
  onDuplicate: (item: FileItem) => void;
  onDownload: (item: FileItem) => void;
  onTrash: (item: FileItem, permanent: boolean) => void;
  onRestore?: (item: FileItem) => void;
}

const TYPE_LABELS: Record<string, string> = {
  image: 'Image',
  video: 'Vidéo',
  audio: 'Audio',
  pdf: 'PDF',
  text: 'Document',
};

const TINTS = {
  blue: 'bg-[var(--badge-blue-bg)] text-[var(--badge-blue-ink)]',
  amber: 'bg-[var(--badge-amber-bg)] text-[var(--badge-amber-ink)]',
  pink: 'bg-[var(--badge-pink-bg)] text-[var(--badge-pink-ink)]',
  neutral: 'bg-[var(--badge-neutral-bg)] text-[var(--badge-neutral-ink)]',
  green: 'bg-[var(--badge-green-bg)] text-[var(--badge-green-ink)]',
  danger: 'bg-danger-soft text-danger',
} as const;

type TileTint = keyof typeof TINTS;

export function MobileActionSheet({
  item,
  categories,
  inTrash = false,
  isPinned = false,
  onClose,
  onOpen,
  onSelectItem,
  onTogglePin,
  onToggleFavorite,
  onToggleCategory,
  onRename,
  onFolderColor,
  onMove,
  onCopy,
  onDuplicate,
  onDownload,
  onTrash,
  onRestore,
}: MobileActionSheetProps) {
  const [showTags, setShowTags] = useState(false);
  const [showMore, setShowMore] = useState(false);

  useEffect(() => {
    setShowTags(false);
    setShowMore(false);
  }, [item?.id]);

  const assignedIds = new Set((item?.categories ?? []).map((c) => c.category_id ?? c.id));

  const isDir = item?.type === 'dir';
  const kind = item && !isDir ? classifyPreview(item.name, item.mime_type) : 'other';
  const hasThumb =
    item !== null && !isDir && (item.has_thumbnail || kind === 'image' || kind === 'video');
  const meta =
    item === null
      ? ''
      : isDir
        ? 'Dossier'
        : `${TYPE_LABELS[kind] ?? 'Fichier'} · ${formatBytes(item.size)}`;

  return (
    <Drawer open={item !== null} onOpenChange={(open) => !open && onClose()}>
      <DrawerContent>
        {item && (
          <>
            <DrawerHeader className="flex flex-row items-center gap-3">
              <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-control bg-tray">
                {hasThumb ? (
                  <img
                    src={thumbUrl(item.id, kind === 'image', inTrash, 200)}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="size-full object-cover"
                  />
                ) : (
                  <FileTypeIcon item={item} size={24} />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <DrawerTitle className="truncate">{item.name}</DrawerTitle>
                <DrawerDescription className="tabular-data">{meta}</DrawerDescription>
              </div>
            </DrawerHeader>

            <div className="scroll-contain flex flex-col gap-3 px-4 pb-6">
              {inTrash ? (
                <>
                  <div className="overflow-hidden rounded-card border border-border-subtle bg-tray/50">
                    {onRestore && (
                      <>
                        <ActionRow
                          icon={<IconRestore size={18} />}
                          label="Restaurer"
                          onClick={() => {
                            onClose();
                            onRestore(item);
                          }}
                        />
                        <Separator />
                      </>
                    )}
                    <ActionRow
                      icon={<IconTrashX size={18} />}
                      label="Supprimer définitivement"
                      destructive
                      onClick={() => {
                        onClose();
                        onTrash(item, true);
                      }}
                    />
                  </div>
                  <Button variant="secondary" className="w-full" onClick={onClose}>
                    Annuler
                  </Button>
                </>
              ) : showTags ? (
                <div className="flex flex-col gap-3">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="Retour"
                      onClick={() => setShowTags(false)}
                      className="hit-target focus-ring flex size-9 items-center justify-center rounded-full bg-tray text-ink-secondary active:scale-90 transition-transform cursor-pointer"
                    >
                      <IconArrowLeft size={18} />
                    </button>
                    <span className="text-[15px] font-semibold text-ink">Tags</span>
                  </div>
                  {categories.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {categories.map((cat) => {
                        const active = assignedIds.has(cat.id);
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => onToggleCategory(item, cat.id, !active)}
                            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-medium transition-colors cursor-pointer ${
                              active
                                ? 'border-[var(--user-accent)] bg-[var(--user-accent)]/14 text-ink'
                                : 'border-border-subtle bg-surface text-ink-secondary'
                            }`}
                          >
                            <span
                              className="size-2 rounded-full"
                              style={{ backgroundColor: cat.color || 'var(--accent-blue)' }}
                            />
                            {cat.name}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-[13px] text-ink-secondary">Aucune catégorie disponible.</p>
                  )}
                  <Button variant="secondary" className="w-full" onClick={() => setShowTags(false)}>
                    Terminé
                  </Button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    <GridTile
                      tint="blue"
                      icon={<IconEye size={20} />}
                      label="Ouvrir"
                      onClick={() => {
                        onClose();
                        onOpen(item);
                      }}
                    />
                    <GridTile
                      tint="amber"
                      icon={
                        item.is_favorite ? (
                          <IconStarFilled size={20} />
                        ) : (
                          <IconStar size={20} />
                        )
                      }
                      label="Favori"
                      ariaLabel={item.is_favorite ? 'Retirer des favoris' : 'Favori'}
                      onClick={() => {
                        onToggleFavorite(item);
                        onClose();
                      }}
                    />
                    <GridTile
                      tint="pink"
                      icon={<IconTag size={20} />}
                      label="Tags"
                      onClick={() => setShowTags(true)}
                    />
                    <GridTile
                      tint="neutral"
                      icon={<IconEdit size={20} />}
                      label="Renommer"
                      onClick={() => {
                        onClose();
                        onRename(item);
                      }}
                    />
                    <GridTile
                      tint="green"
                      icon={<IconFolderShare size={20} />}
                      label="Déplacer"
                      onClick={() => {
                        onClose();
                        onMove(item);
                      }}
                    />
                    <GridTile
                      tint="danger"
                      icon={<IconTrash size={20} />}
                      label="Supprimer"
                      destructive
                      onClick={() => {
                        onClose();
                        onTrash(item, false);
                      }}
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <button
                      type="button"
                      aria-expanded={showMore}
                      onClick={() => setShowMore((v) => !v)}
                      className="flex min-h-[40px] w-full items-center justify-between rounded-control px-2 text-[13px] font-medium text-ink-secondary active:bg-surface-hover cursor-pointer focus-ring"
                    >
                      <span>Autres actions</span>
                      {showMore ? <IconChevronUp size={16} /> : <IconChevronDown size={16} />}
                    </button>
                    {showMore && (
                      <div className="overflow-hidden rounded-card border border-border-subtle bg-tray/50">
                        <ActionRow
                          icon={<IconDownload size={18} />}
                          label="Télécharger"
                          onClick={() => {
                            onClose();
                            onDownload(item);
                          }}
                        />
                        {onSelectItem && (
                          <>
                            <Separator />
                            <ActionRow
                              icon={<IconCheckbox size={18} />}
                              label="Sélectionner"
                              onClick={() => {
                                onSelectItem(item);
                                onClose();
                              }}
                            />
                          </>
                        )}
                        {isDir && onTogglePin && (
                          <>
                            <Separator />
                            <ActionRow
                              icon={isPinned ? <IconPinnedOff size={18} /> : <IconPin size={18} />}
                              label={isPinned ? 'Désépingler' : 'Épingler en accès rapide'}
                              onClick={() => {
                                onTogglePin(item);
                                onClose();
                              }}
                            />
                          </>
                        )}
                        {isDir && (
                          <>
                            <Separator />
                            <ActionRow
                              icon={<IconPalette size={18} />}
                              label="Couleur du dossier"
                              onClick={() => {
                                onClose();
                                onFolderColor(item);
                              }}
                            />
                          </>
                        )}
                        <Separator />
                        <ActionRow
                          icon={<IconCopy size={18} />}
                          label="Copier vers…"
                          onClick={() => {
                            onClose();
                            onCopy(item);
                          }}
                        />
                        <Separator />
                        <ActionRow
                          icon={<IconCopy size={18} />}
                          label="Dupliquer ici"
                          onClick={() => {
                            onClose();
                            onDuplicate(item);
                          }}
                        />
                      </div>
                    )}
                  </div>

                  <Button variant="secondary" className="w-full" onClick={onClose}>
                    Annuler
                  </Button>
                </>
              )}
            </div>
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}

function GridTile({
  icon,
  label,
  tint,
  destructive = false,
  ariaLabel,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  tint: TileTint;
  destructive?: boolean;
  ariaLabel?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel ?? label}
      onClick={onClick}
      className="flex min-h-[84px] flex-col items-center justify-center gap-1.5 rounded-card px-1 py-2 active:scale-[0.94] transition-transform duration-[90ms] cursor-pointer focus-ring"
    >
      <span className={`flex size-11 shrink-0 items-center justify-center rounded-full ${TINTS[tint]}`}>
        {icon}
      </span>
      <span
        className={`truncate max-w-full text-[12px] font-medium leading-tight ${
          destructive ? 'text-danger' : 'text-ink'
        }`}
      >
        {label}
      </span>
    </button>
  );
}

function ActionRow({
  icon,
  label,
  destructive = false,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  destructive?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-[46px] w-full items-center gap-3 px-3.5 text-[14px] font-medium active:bg-surface-hover transition-colors cursor-pointer focus-ring ${
        destructive ? 'text-danger' : 'text-ink'
      }`}
    >
      <span className={destructive ? 'text-danger' : 'text-ink-secondary'}>{icon}</span>
      <span className="truncate">{label}</span>
    </button>
  );
}
