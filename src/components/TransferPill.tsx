import { IconArrowDown, IconArrowUp, IconCheck, IconX } from '@tabler/icons-react';
import { AnimatePresence, motion } from 'motion/react';
import { api } from '@/lib/tauri';
import { useDriveStore } from '@/stores/driveStore';

export function TransferPill() {
  const transfers = useDriveStore((s) => s.transfers);
  const dismissTransfer = useDriveStore((s) => s.dismissTransfer);
  const list = Object.values(transfers);
  if (list.length === 0) return null;

  const active = [...list].reverse().find((t) => t.status === 'running') ?? list[list.length - 1];
  const pct =
    active.total > 0 ? Math.min(100, Math.round((active.loaded / active.total) * 100)) : 0;

  return (
    <AnimatePresence>
      <motion.div
        key={active.id}
        initial={{ opacity: 0, y: 16, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.96 }}
        className="fixed inset-x-4 bottom-[86px] z-30 mx-auto flex max-w-[358px] items-center gap-3 rounded-full border border-border-default bg-surface px-3.5 py-2 shadow-[var(--shadow-popover)]"
      >
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-tray text-ink">
          {active.status === 'completed' ? (
            <IconCheck size={15} className="text-[var(--accent-emerald)]" />
          ) : active.kind === 'upload' ? (
            <IconArrowUp size={15} />
          ) : (
            <IconArrowDown size={15} />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[12.5px] font-medium text-ink">{active.name}</span>
            <span className="text-[11px] font-semibold text-ink-secondary tabular-data">
              {active.status === 'completed'
                ? 'Terminé'
                : active.status === 'failed'
                  ? 'Échec'
                  : `${pct}%`}
            </span>
          </div>
          {active.status === 'running' && (
            <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-tray">
              <div
                className="h-full rounded-full bg-[var(--user-accent)] transition-[width] duration-150"
                style={{ width: `${Math.max(6, pct)}%` }}
              />
            </div>
          )}
        </div>
        <button
          type="button"
          aria-label="Fermer le transfert"
          onClick={() => {
            if (active.status === 'running') void api.cancelTransfer(active.id);
            dismissTransfer(active.id);
          }}
          className="hit-target focus-ring flex size-9 shrink-0 items-center justify-center rounded-full text-ink-secondary active:bg-surface-hover cursor-pointer"
        >
          <IconX size={16} />
        </button>
      </motion.div>
    </AnimatePresence>
  );
}
