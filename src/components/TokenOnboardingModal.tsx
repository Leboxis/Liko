import { useState, type FormEvent } from 'react';
import { IconCloudLock, IconKey } from '@tabler/icons-react';
import { motion } from 'motion/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/ui/spinner';
import { api } from '@/lib/tauri';
import { useDriveStore } from '@/stores/driveStore';

export function TokenOnboardingModal() {
  const [token, setToken] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const setSessionData = useDriveStore((s) => s.setSessionData);
  const bootstrap = useDriveStore((s) => s.bootstrap);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = token.trim();
    if (!trimmed) {
      setError('Colle ton token API Infomaniak.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const [profile, drive] = await api.authSaveToken(trimmed);
      setSessionData(profile, drive);
      void bootstrap();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("reading 'invoke'") || !('__TAURI_INTERNALS__' in window)) {
        setError('Backend Tauri non détecté : ouvre Liko via « npm run tauri dev » (fenêtre native), pas dans un navigateur classique.');
      } else {
        setError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      data-testid="token-onboarding"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-canvas px-5 safe-top safe-bottom"
    >
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
        className="w-full max-w-[350px] rounded-shell border border-border-default bg-surface p-6 shadow-[var(--shadow-popover)]"
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex size-12 items-center justify-center rounded-squircle bg-[var(--user-accent)]/14 text-[var(--user-accent-text)] border border-[var(--user-accent)]/25">
            <IconCloudLock size={24} stroke={1.8} />
          </div>
          <Badge variant="pink">kDrive</Badge>
        </div>

        <h1 className="text-[22px] font-semibold tracking-[-0.03em] text-ink">
          Connexion à Liko
        </h1>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-secondary">
          Client personnel Infomaniak kDrive 120Hz. Saisis ton token API pour accéder à ton espace.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
              Token API Infomaniak
            </span>
            <div className="relative">
              <IconKey
                size={16}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted"
              />
              <Input
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Coller le token Bearer..."
                autoCapitalize="none"
                autoCorrect="off"
                enterKeyHint="done"
                className="pl-10"
              />
            </div>
          </label>

          {error && (
            <p className="rounded-control border border-danger-border bg-danger-soft px-3 py-2 text-[12.5px] text-danger" role="alert">
              {error}
            </p>
          )}

          <Button type="submit" variant="accent" size="lg" disabled={submitting} className="mt-1 w-full">
            {submitting ? (
              <>
                <Spinner size={18} label="Connexion en cours" />
                Connexion…
              </>
            ) : (
              'Se connecter à kDrive'
            )}
          </Button>
        </form>
      </motion.div>
    </div>
  );
}
