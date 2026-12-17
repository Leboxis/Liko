import { IconAlertCircle, IconArrowBackUp } from '@tabler/icons-react';
import { Toast } from '@/components/ui/toast';
import { useDriveStore } from '@/stores/driveStore';

export function ApiErrorToast() {
  const apiError = useDriveStore((s) => s.apiError);
  const clearApiError = useDriveStore((s) => s.clearApiError);

  const friendlyMessage = apiError?.message.includes("reading 'invoke'")
    ? 'Backend Tauri inactif : utilise la fenêtre native « npm run tauri dev ».'
    : apiError?.message;

  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-[86px] z-40 mx-auto max-w-[358px]">
      <Toast
        open={Boolean(apiError)}
        tone="danger"
        role="alert"
        onDismiss={clearApiError}
        dismissLabel="Fermer l’erreur"
        actions={
          apiError?.retry ? (
            <button
              type="button"
              onClick={() => {
                const retry = apiError.retry;
                clearApiError();
                retry?.();
              }}
              className="hit-target shrink-0 rounded-full bg-surface px-2.5 py-1.5 text-[12px] font-semibold text-danger transition-transform duration-[90ms] active:scale-95 cursor-pointer focus-ring"
            >
              Réessayer
            </button>
          ) : undefined
        }
      >
        <IconAlertCircle size={18} aria-hidden="true" className="shrink-0 text-danger" />
        <p className="min-w-0 flex-1 text-[12.5px] leading-snug text-ink">{friendlyMessage}</p>
      </Toast>
    </div>
  );
}

export function UndoToast() {
  const undoToast = useDriveStore((s) => s.undoToast);
  const undoLastAction = useDriveStore((s) => s.undoLastAction);
  const dismissUndoToast = useDriveStore((s) => s.dismissUndoToast);

  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-[86px] z-30 mx-auto max-w-[358px]">
      <Toast
        open={Boolean(undoToast)}
        tone="cta"
        shape="pill"
        onDismiss={dismissUndoToast}
        dismissLabel="Fermer"
        className="justify-between"
        actions={
          <button
            type="button"
            onClick={() => void undoLastAction()}
            className="hit-target flex shrink-0 items-center gap-1 rounded-full bg-white/15 px-2.5 py-1.5 text-[12px] font-semibold transition-transform duration-[90ms] active:scale-95 cursor-pointer focus-ring"
          >
            <IconArrowBackUp size={13} aria-hidden="true" />
            Annuler
          </button>
        }
      >
        <span className="truncate text-[13px] font-medium">{undoToast}</span>
      </Toast>
    </div>
  );
}
