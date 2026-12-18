import { memo, useState } from 'react';
import {
  IconCheck,
  IconCopy,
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

  if (count <= 0) return null;

  return (
    <>
      <motion.div
        data-testid="bulk-action-bar"
        initial={{ opacity: 0, y: 18, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 18, scale: 0.96 }}
        className="liko-dock-glass fixed inset-x-3 bottom-[84px] z-30 mx-auto flex max-w-[366px] flex-col gap-2 rounded-xl border border-border-default p-2.5"
      >
        <div className="flex items-center justify-between px-1.5">
          <span className="text-[12.5px] font-semibold text-ink tabular-data">
            {count} sélectionné{count > 1 ? 's' : ''}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Tout sélectionner"
              onClick={onSelectAll}
              className="flex h-7 items-center gap-1 rounded-full bg-tray px-2.5 text-[11.5px] font-medium text-ink-secondary active:scale-95 cursor-pointer"
            >
              <IconSelectAll size={13} />
              Tout
            </button>
            <button
              type="button"
              aria-label="Annuler la sélection"
              onClick={onClear}
              className="hit-target focus-ring flex size-9 items-center justify-center rounded-full bg-tray text-ink-secondary active:scale-95 transition-transform duration-[90ms] cursor-pointer"
            >
              <IconX size={16} />
            </button>
          </div>
        </div>

        <div className="flex items-center justify-around gap-1">
          {!inTrash ? (
            <>
              <BulkBtn icon={<IconStar size={17} />} label="Favori" onClick={onFavorite} />
              {categories.length > 0 && (
                <BulkBtn icon={<IconTag size={17} />} label="Tag" onClick={() => setCatOpen(true)} />
              )}
              <BulkBtn icon={<IconFolderShare size={17} />} label="Déplacer" onClick={onMove} />
              <BulkBtn icon={<IconCopy size={17} />} label="Copier" onClick={onCopy} />
              <BulkBtn icon={<IconCheck size={17} />} label="Dupliquer" onClick={onDuplicate} />
              <BulkBtn icon={<IconTrash size={17} />} label="Corbeille" destructive onClick={onTrash} />
            </>
          ) : (
            <>
              {onRestore && (
                <BulkBtn icon={<IconRestore size={17} />} label="Restaurer" onClick={onRestore} />
              )}
              <BulkBtn icon={<IconTrash size={17} />} label="Supprimer" destructive onClick={onTrash} />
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
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-border-subtle bg-tray px-3.5 text-[13px] font-medium text-ink active:scale-95 cursor-pointer"
              >
                <span
                  className="size-2.5 rounded-full"
                  style={{ backgroundColor: cat.color || 'var(--accent-blue)' }}
                />
                {cat.name}
              </button>
            ))}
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
      className={`flex min-h-[46px] flex-1 flex-col items-center justify-center gap-0.5 rounded-sm py-1.5 active:scale-90 transition-transform duration-[90ms] cursor-pointer focus-ring ${
        destructive ? 'text-danger' : 'text-ink'
      }`}
    >
      {icon}
      <span className="text-[10px] font-medium leading-tight">{label}</span>
    </button>
  );
}
