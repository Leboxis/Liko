import {
  IconCheckbox,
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
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { Separator } from '@/components/ui/separator';
import { formatBytes } from '@/lib/format';
import type { Category, FileItem } from '@/lib/tauri';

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
  const assignedIds = new Set((item?.categories ?? []).map((c) => c.category_id ?? c.id));

  return (
    <Drawer open={item !== null} onOpenChange={(open) => !open && onClose()}>
      <DrawerContent>
        {item && (
          <>
            <DrawerHeader>
              <DrawerTitle className="truncate">{item.name}</DrawerTitle>
              <DrawerDescription className="tabular-data">
                {item.type === 'dir' ? 'Dossier' : formatBytes(item.size)}
              </DrawerDescription>
            </DrawerHeader>

            <div className="scroll-contain flex flex-col gap-2 px-4 pb-6">
              {!inTrash ? (
                <>
                  {/* iOS Share Sheet style 4-column quick actions */}
                  <div className="grid grid-cols-4 gap-2 pb-1">
                    <QuickTile
                      icon={
                        item.is_favorite ? (
                          <IconStarFilled size={20} className="text-star" />
                        ) : (
                          <IconStar size={20} />
                        )
                      }
                      label={item.is_favorite ? 'Retirer des favoris' : 'Favori'}
                      shortLabel={item.is_favorite ? 'Retirer' : 'Favori'}
                      onClick={() => {
                        onToggleFavorite(item);
                        onClose();
                      }}
                    />
                    <QuickTile
                      icon={<IconDownload size={20} />}
                      label="Télécharger"
                      shortLabel="Sauver"
                      onClick={() => {
                        onDownload(item);
                        onClose();
                      }}
                    />
                    <QuickTile
                      icon={<IconEdit size={20} />}
                      label="Renommer"
                      shortLabel="Renommer"
                      onClick={() => {
                        onClose();
                        onRename(item);
                      }}
                    />
                    <QuickTile
                      icon={<IconTrash size={20} />}
                      label="Mettre à la corbeille"
                      shortLabel="Corbeille"
                      destructive
                      onClick={() => {
                        onClose();
                        onTrash(item, false);
                      }}
                    />
                  </div>

                  <div className="overflow-hidden rounded-card border border-border-subtle bg-tray/50">
                    <ActionRow
                      icon={<IconEye size={18} />}
                      label={item.type === 'dir' ? 'Ouvrir le dossier' : 'Aperçu QuickLook'}
                      onClick={() => {
                        onClose();
                        onOpen(item);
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
                    {item.type === 'dir' && onTogglePin && (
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
                    {item.type === 'dir' && (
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
                      icon={<IconFolderShare size={18} />}
                      label="Déplacer vers…"
                      onClick={() => {
                        onClose();
                        onMove(item);
                      }}
                    />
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

                  {categories.length > 0 && (
                    <div className="rounded-card border border-border-subtle bg-tray/50 p-3">
                      <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                        <IconTag size={13} />
                        Catégories
                      </div>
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
                    </div>
                  )}
                </>
              ) : (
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
              )}
            </div>
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}

function QuickTile({
  icon,
  label,
  shortLabel,
  destructive = false,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  shortLabel: string;
  destructive?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-card border border-border-subtle bg-tray/70 px-1 py-2 active:scale-[0.94] transition-transform duration-[90ms] cursor-pointer focus-ring ${
        destructive ? 'text-danger' : 'text-ink'
      }`}
    >
      {icon}
      <span className="truncate max-w-full text-[10.5px] font-medium leading-tight">
        {shortLabel}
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
