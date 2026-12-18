import { memo, useState } from 'react';
import {
  IconCheck,
  IconCopy,
  IconDots,
  IconFolderShare,
  IconRestore,
  IconSelectAll,
  IconStar,
  IconTag,
  IconTrash,
  IconX,
} from '@tabler/icons-react';
import { motion } from 'motion/react';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Separator } from '@/components/ui/separator';
import type { Category } from '@/lib/tauri';

interface BulkActionBarProps {
  count: number;
  inTrash?: boolean;
  categories: Category[];
  onSelectAll: () => void;
  onClear: () => void;
  onFavorite: () => void;
  onAssignCategory: (categoryId: number) => void;
  onMove: () => void;
  onCopy: () => void;
  onDuplicate: () => void;
  onTrash: () => void;
  onRestore?: () => void;
}

export const BulkActionBar = memo(function BulkActionBar({
  count,
  inTrash = false,
  categories,
  onSelectAll,
  onClear,
  onFavorite,
  onAssignCategory,
  onMove,
  onCopy,
  onDuplicate,
  onTrash,
  onRestore,
}: BulkActionBarProps) {
  const [catOpen, setCatOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  if (count <= 0) return null;

  return (
    <>
      <motion.div
        data-testid="bulk-action-bar"
        initial={{ opacity: 0, y: 18, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 18, scale: 0.96 }}
        className="liko-dock-glass fixed inset-x-3 bottom-[88px] z-30 mx-auto flex max-w-[380px] flex-col gap-2.5 rounded-2xl border border-border-default p-3"
      >
        <div className="flex items-center justify-between px-1">
          <span className="text-[13px] font-semibold text-ink tabular-data">
            {count} sélectionné{count > 1 ? 's' : ''}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Tout sélectionner"
              onClick={onSelectAll}
              className="flex h-8 items-center gap-1.5 rounded-full bg-tray px-3 text-[12px] font-medium text-ink-secondary active:scale-95 cursor-pointer"
            >
              <IconSelectAll size={14} />
              Tout
            </button>
            <button
              type="button"
              aria-label="Annuler la sélection"
              onClick={onClear}
              className="hit-target focus-ring flex size-10 items-center justify-center rounded-full bg-tray text-ink-secondary active:scale-95 transition-transform duration-[90ms] cursor-pointer"
            >
              <IconX size={18} />
            </button>
          </div>
        </div>

        <div className="flex items-center justify-around gap-1.5">
          {!inTrash ? (
            <>
              <BulkBtn icon={<IconStar size={20} />} label="Favori" onClick={onFavorite} />
              <BulkBtn icon={<IconFolderShare size={20} />} label="Déplacer" onClick={onMove} />
              <BulkBtn icon={<IconCopy size={20} />} label="Copier" onClick={onCopy} />
              <BulkBtn icon={<IconTrash size={20} />} label="Supprimer" destructive onClick={onTrash} />
              <BulkBtn icon={<IconDots size={20} />} label="Plus" onClick={() => setMoreOpen(true)} />
            </>
          ) : (
            <>
              {onRestore && (
                <BulkBtn icon={<IconRestore size={20} />} label="Restaurer" onClick={onRestore} />
              )}
              <BulkBtn icon={<IconTrash size={20} />} label="Supprimer" destructive onClick={onTrash} />
            </>
          )}
        </div>
      </motion.div>

      <Drawer open={catOpen} onOpenChange={setCatOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Taguer {count} élément(s)</DrawerTitle>
          </DrawerHeader>
          <div className="flex flex-wrap gap-2 px-5 pb-6">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  onAssignCategory(cat.id);
                  setCatOpen(false);
                }}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-border-subtle bg-tray px-4 text-[14px] font-medium text-ink active:scale-95 cursor-pointer"
              >
                <span
                  className="size-3 rounded-full"
                  style={{ backgroundColor: cat.color || 'var(--accent-blue)' }}
                />
                {cat.name}
              </button>
            ))}
          </div>
        </DrawerContent>
      </Drawer>

      <Drawer open={moreOpen} onOpenChange={setMoreOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Plus d'actions</DrawerTitle>
          </DrawerHeader>
          <div className="flex flex-col gap-1 px-4 pb-6">
            {categories.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  setCatOpen(true);
                }}
                className="focus-ring flex min-h-[52px] w-full items-center gap-3 rounded-squircle px-4 text-[15px] font-medium text-ink active:bg-surface-hover transition-colors cursor-pointer"
              >
                <span className="text-ink-secondary">
                  <IconTag size={20} />
                </span>
                <span>Taguer</span>
              </button>
            )}
            <Separator />
            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                onDuplicate();
              }}
              className="focus-ring flex min-h-[52px] w-full items-center gap-3 rounded-squircle px-4 text-[15px] font-medium text-ink active:bg-surface-hover transition-colors cursor-pointer"
            >
              <span className="text-ink-secondary">
                <IconCheck size={20} />
              </span>
              <span>Dupliquer</span>
            </button>
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
});

function BulkBtn({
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
      className={`flex min-h-[52px] flex-1 flex-col items-center justify-center gap-1 rounded-xl py-2 active:scale-90 transition-transform duration-[90ms] cursor-pointer focus-ring ${
        destructive ? 'text-danger' : 'text-ink'
      }`}
    >
      {icon}
      <span className="text-[11px] font-medium leading-tight">{label}</span>
    </button>
  );
}
