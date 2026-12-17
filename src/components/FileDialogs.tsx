import { useEffect, useState } from 'react';
import { IconArrowUp, IconFolderFilled } from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { api, type FileItem } from '@/lib/tauri';

const FOLDER_COLORS = [
  '#FF007A',
  '#008AFD',
  '#10B981',
  '#F59E0B',
  '#8B5CF6',
  '#EF4444',
  '#64748B',
];

export function PromptModal({
  open,
  title,
  initialValue = '',
  confirmLabel = 'Valider',
  onClose,
  onSubmit,
}: {
  open: boolean;
  title: string;
  initialValue?: string;
  confirmLabel?: string;
  onClose: () => void;
  onSubmit: (value: string) => Promise<void> | void;
}) {
  const [val, setVal] = useState(initialValue);
  useEffect(() => {
    if (open) setVal(initialValue);
  }, [open, initialValue]);

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <Input
          value={val}
          onChange={(e) => setVal(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && val.trim()) {
              void onSubmit(val.trim());
              onClose();
            }
          }}
          autoFocus
          className="mt-3"
        />
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button
            variant="accent"
            disabled={!val.trim()}
            onClick={() => {
              void onSubmit(val.trim());
              onClose();
            }}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function FolderColorModal({
  folder,
  onClose,
  onSelectColor,
}: {
  folder: { id: number; name: string; color?: string | null } | null;
  onClose: () => void;
  onSelectColor: (folderId: number, color: string) => Promise<void> | void;
}) {
  return (
    <Drawer open={folder !== null} onOpenChange={(v) => !v && onClose()}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Couleur — {folder?.name}</DrawerTitle>
        </DrawerHeader>
        <div className="flex flex-wrap justify-center gap-3 px-5 pb-7 pt-2">
          {FOLDER_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Choisir ${c}`}
              onClick={() => {
                if (!folder) return;
                void onSelectColor(folder.id, c);
                onClose();
              }}
              className="flex size-12 items-center justify-center rounded-full border border-border-subtle active:scale-90 transition-transform cursor-pointer"
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

export function FolderPickerModal({
  open,
  mode,
  rootId,
  onClose,
  onPick,
}: {
  open: boolean;
  mode: 'move' | 'copy';
  rootId: number;
  onClose: () => void;
  onPick: (destId: number) => Promise<void> | void;
}) {
  const [folders, setFolders] = useState<FileItem[]>([]);
  const [trail, setTrail] = useState<{ id: number; name: string }[]>([]);
  const currentId = trail.length > 0 ? trail[trail.length - 1].id : rootId;
  const currentName = trail.length > 0 ? trail[trail.length - 1].name : 'Drive';

  useEffect(() => {
    if (!open) return;
    setTrail([]);
  }, [open, rootId]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void api
      .listFolder(currentId, 'name', 'asc', false)
      .then((page) => {
        if (active) setFolders(page.files.filter((f) => f.type === 'dir'));
      })
      .catch(() => {
        if (active) setFolders([]);
      });
    return () => {
      active = false;
    };
  }, [open, currentId]);

  return (
    <Drawer open={open} onOpenChange={(v) => !v && onClose()}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>{mode === 'move' ? 'Déplacer vers…' : 'Copier vers…'}</DrawerTitle>
        </DrawerHeader>
        <div className="scroll-contain flex max-h-[50dvh] flex-col gap-1.5 px-4 pb-4">
          {trail.length > 0 && (
            <button
              type="button"
              aria-label="Dossier parent"
              onClick={() => setTrail((prev) => prev.slice(0, -1))}
              className="flex min-h-[46px] items-center gap-3 rounded-[12px] border border-border-default bg-surface px-3 text-left text-[13px] font-medium text-ink-secondary cursor-pointer"
            >
              <IconArrowUp size={18} />
              <span className="truncate">Remonter depuis {currentName}</span>
            </button>
          )}
          {folders.map((dir) => (
            <button
              key={dir.id}
              type="button"
              onClick={() => setTrail((prev) => [...prev, { id: dir.id, name: dir.name }])}
              className="flex min-h-[46px] items-center gap-3 rounded-[12px] border border-border-subtle bg-tray px-3 text-left text-[14px] font-medium text-ink cursor-pointer"
            >
              <IconFolderFilled size={20} style={{ color: dir.color || 'var(--user-accent)' }} />
              <span className="truncate">{dir.name}</span>
            </button>
          ))}
          {folders.length === 0 && (
            <p className="py-6 text-center text-[13px] text-ink-secondary">
              Aucun sous-dossier ici.
            </p>
          )}
        </div>
        <div className="flex gap-2 px-4 pb-6 pt-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            Annuler
          </Button>
          <Button
            variant="accent"
            className="flex-1"
            onClick={() => {
              void onPick(currentId);
              onClose();
            }}
          >
            {mode === 'move' ? 'Déplacer ici' : 'Copier ici'}
          </Button>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

export function ConfirmTrashModal({
  open,
  count,
  permanent,
  onClose,
  onConfirm,
}: {
  open: boolean;
  count: number;
  permanent: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
}) {
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {permanent ? 'Supprimer définitivement ?' : 'Mettre à la corbeille ?'}
          </DialogTitle>
          <DialogDescription>
            {permanent
              ? `${count} élément(s) seront supprimés de manière irréversible.`
              : `${count} élément(s) seront déplacés dans la corbeille.`}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              void onConfirm();
              onClose();
            }}
          >
            {permanent ? 'Supprimer' : 'Corbeille'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ConfirmDuplicateUploadModal({
  open,
  targetFolderName,
  duplicateNames,
  nonDuplicateCount,
  onCancel,
  onUploadAll,
  onSkipDuplicates,
}: {
  open: boolean;
  targetFolderName: string;
  duplicateNames: string[];
  nonDuplicateCount: number;
  onCancel: () => void;
  onUploadAll: () => void;
  onSkipDuplicates: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Doublons détectés</DialogTitle>
          <DialogDescription>
            {duplicateNames.length} fichier(s) existent déjà dans « {targetFolderName} ».
          </DialogDescription>
        </DialogHeader>
        <div className="mt-3 max-h-[120px] overflow-y-auto rounded-[12px] border border-border-subtle bg-tray p-2.5 text-[12px] text-ink-secondary">
          {duplicateNames.slice(0, 6).map((n) => (
            <div key={n} className="truncate py-0.5">
              • {n}
            </div>
          ))}
          {duplicateNames.length > 6 && (
            <div className="pt-0.5 text-ink-muted">+{duplicateNames.length - 6} autre(s)</div>
          )}
        </div>
        <div className="mt-4 flex flex-col gap-2">
          <Button variant="accent" className="w-full" onClick={onUploadAll}>
            Importer tout quand même
          </Button>
          {nonDuplicateCount > 0 && (
            <Button variant="secondary" className="w-full" onClick={onSkipDuplicates}>
              Importer uniquement les {nonDuplicateCount} nouveau(x)
            </Button>
          )}
          <Button variant="ghost" className="w-full" onClick={onCancel}>
            Annuler
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
