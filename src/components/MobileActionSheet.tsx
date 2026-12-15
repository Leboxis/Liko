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
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerDescription } from '@/components/ui/drawer';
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
  const assignedIds = new Set((item?.categories ?? []).map((c) => c.category_id));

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

            <div className="scroll-contain flex flex-col gap-1 px-4 pb-6">
              {!inTrash ? (
                <>
                  <ActionRow
                    icon={<IconEye size={19} />}
                    label={item.type === 'dir' ? 'Ouvrir le dossier' : 'Aperçu QuickLook'}
                    onClick={() => {
                      onClose();
                      onOpen(item);
                    }}
                  />
                  {onSelectItem && (
                    <ActionRow
                      icon={<IconCheckbox size={19} />}
                      label="Sélectionner"
                      onClick={() => {
                        onSelectItem(item);
                        onClose();
                      }}
                    />
                  )}
                  {item.type === 'dir' && onTogglePin && (
                    <ActionRow
                      icon={isPinned ? <IconPinnedOff size={19} /> : <IconPin size={19} />}
                      label={isPinned ? 'Désépingler' : 'Épingler en accès rapide'}
                      onClick={() => {
                        onTogglePin(item);
                        onClose();
                      }}
                    />
                  )}
                  <ActionRow
                    icon={
                      item.is_favorite ? (
                        <IconStarFilled size={19} className="text-[#FBBF24]" />
                      ) : (
                        <IconStar size={19} />
                      )
                    }
                    label={item.is_favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                    onClick={() => {
                      onToggleFavorite(item);
                      onClose();
                    }}
                  />
                  <ActionRow
                    icon={<IconDownload size={19} />}
                    label="Télécharger"
                    onClick={() => {
                      onDownload(item);
                      onClose();
                    }}
                  />

                  <Separator className="my-1.5" />

                  <ActionRow
                    icon={<IconEdit size={19} />}
                    label="Renommer"
                    onClick={() => {
                      onClose();
                      onRename(item);
                    }}
                  />
                  {item.type === 'dir' && (
                    <ActionRow
                      icon={<IconPalette size={19} />}
                      label="Couleur du dossier"
                      onClick={() => {
                        onClose();
                        onFolderColor(item);
                      }}
                    />
                  )}
                  <ActionRow
                    icon={<IconFolderShare size={19} />}
                    label="Déplacer vers…"
                    onClick={() => {
                      onClose();
                      onMove(item);
                    }}
                  />
                  <ActionRow
                    icon={<IconCopy size={19} />}
                    label="Copier / Dupliquer"
                    onClick={() => {
                      onClose();
                      onCopy(item);
                    }}
                  />
                  <ActionRow
                    icon={<IconCopy size={19} />}
                    label="Dupliquer ici"
                    onClick={() => {
                      onClose();
                      onDuplicate(item);
                    }}
                  />

                  {categories.length > 0 && (
                    <>
                      <Separator className="my-1.5" />
                      <div className="px-2 py-1.5">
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
                                    : 'border-border-subtle bg-tray text-ink-secondary'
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
                    </>
                  )}

                  <Separator className="my-1.5" />
                  <ActionRow
                    icon={<IconTrash size={19} />}
                    label="Mettre à la corbeille"
                    destructive
                    onClick={() => {
                      onClose();
                      onTrash(item, false);
                    }}
                  />
                </>
              ) : (
                <>
                  {onRestore && (
                    <ActionRow
                      icon={<IconRestore size={19} />}
                      label="Restaurer"
                      onClick={() => {
                        onClose();
                        onRestore(item);
                      }}
                    />
                  )}
                  <ActionRow
                    icon={<IconTrashX size={19} />}
                    label="Supprimer définitivement"
                    destructive
                    onClick={() => {
                      onClose();
                      onTrash(item, true);
                    }}
                  />
                </>
              )}
            </div>
          </>
        )}
      </DrawerContent>
    </Drawer>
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
      className={`flex min-h-[46px] w-full items-center gap-3 rounded-[12px] px-3 text-[14.5px] font-medium active:bg-surface-hover transition-colors cursor-pointer ${
        destructive ? 'text-[#EF4444]' : 'text-ink'
      }`}
    >
      <span className={destructive ? 'text-[#EF4444]' : 'text-ink-secondary'}>{icon}</span>
      <span className="truncate">{label}</span>
    </button>
  );
}
