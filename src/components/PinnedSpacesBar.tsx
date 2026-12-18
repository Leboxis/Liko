import { memo } from 'react';
import { IconFolderFilled, IconPin, IconX } from '@tabler/icons-react';
import type { PinnedSpace } from '@/lib/tauri';

interface PinnedSpacesBarProps {
  spaces: PinnedSpace[];
  activeFolderId?: number;
  onOpenFolder: (folderId: number, label: string) => void;
  onUnpin: (folderId: number) => void;
}

export const PinnedSpacesBar = memo(function PinnedSpacesBar({
  spaces,
  activeFolderId,
  onOpenFolder,
  onUnpin,
}: PinnedSpacesBarProps) {
  if (spaces.length === 0) return null;

  return (
    <div
      data-testid="pinned-spaces-bar"
      className="flex items-center gap-1.5 overflow-x-auto px-3 pt-2.5 pb-0.5 whitespace-nowrap"
    >
      <IconPin size={13} className="shrink-0 text-ink-muted" />
      {spaces.map((sp) => {
        const active = sp.folder_id === activeFolderId;
        return (
          <div
            key={sp.folder_id}
            className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border pl-2.5 pr-1.5 py-1.5 text-[12.5px] font-medium transition-colors ${
              active
                ? 'border-[var(--user-accent)]/40 bg-[var(--user-accent)]/14 text-ink'
                : 'border-border-subtle liko-glass text-ink'
            }`}
          >
            <button
              type="button"
              onClick={() => onOpenFolder(sp.folder_id, sp.label)}
              className="focus-ring flex items-center gap-1.5 max-w-[110px] cursor-pointer"
            >
              <IconFolderFilled size={13} style={{ color: sp.color || 'var(--user-accent)' }} />
              <span className="truncate">{sp.label}</span>
            </button>
            <button
              type="button"
              aria-label={`Désépingler ${sp.label}`}
              onClick={() => onUnpin(sp.folder_id)}
              className="focus-ring flex size-6 items-center justify-center rounded-full text-ink-muted active:text-ink cursor-pointer"
            >
              <IconX size={10} />
            </button>
          </div>
        );
      })}
    </div>
  );
});
