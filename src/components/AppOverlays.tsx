import { IconAlertCircle, IconArrowBackUp, IconX } from '@tabler/icons-react';
import { AnimatePresence, motion } from 'motion/react';
import { useDriveStore } from '@/stores/driveStore';

export function ApiErrorToast() {
  const apiError = useDriveStore((s) => s.apiError);
  const clearApiError = useDriveStore((s) => s.clearApiError);

  const friendlyMessage = apiError?.message.includes("reading 'invoke'")
    ? 'Backend Tauri inactif : utilise la fenêtre native « npm run tauri dev ».'
    : apiError?.message;

  return (
    <AnimatePresence>
      {apiError && (
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 14 }}
          className="fixed inset-x-4 bottom-[86px] z-40 mx-auto flex max-w-[358px] items-center gap-2.5 rounded-[16px] border border-[#EF4444]/30 bg-surface px-3.5 py-2.5 shadow-[var(--shadow-popover)]"
        >
          <IconAlertCircle size={18} className="shrink-0 text-[#EF4444]" />
          <p className="min-w-0 flex-1 text-[12.5px] leading-snug text-ink">{friendlyMessage}</p>
          {apiError.retry && (
            <button
              type="button"
              onClick={() => {
                const retry = apiError.retry;
                clearApiError();
                retry?.();
              }}
              className="shrink-0 rounded-full bg-tray px-2.5 py-1 text-[12px] font-medium text-ink cursor-pointer"
            >
              Réessayer
            </button>
          )}
          <button
            type="button"
            aria-label="Fermer l'erreur"
            onClick={clearApiError}
            className="flex size-7 shrink-0 items-center justify-center rounded-full text-ink-secondary cursor-pointer"
          >
            <IconX size={14} />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function UndoToast() {
  const undoToast = useDriveStore((s) => s.undoToast);
  const undoLastAction = useDriveStore((s) => s.undoLastAction);
  const dismissUndoToast = useDriveStore((s) => s.dismissUndoToast);

  return (
    <AnimatePresence>
      {undoToast && (
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 14 }}
          className="fixed inset-x-4 bottom-[86px] z-30 mx-auto flex max-w-[358px] items-center justify-between gap-2 rounded-full border border-border-default bg-cta px-4 py-2.5 text-cta-ink shadow-[var(--shadow-popover)]"
        >
          <span className="truncate text-[13px] font-medium">{undoToast}</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void undoLastAction()}
              className="flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[12px] font-semibold cursor-pointer"
            >
              <IconArrowBackUp size={13} />
              Annuler
            </button>
            <button
              type="button"
              aria-label="Fermer"
              onClick={dismissUndoToast}
              className="flex size-6 items-center justify-center rounded-full opacity-70 cursor-pointer"
            >
              <IconX size={13} />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
