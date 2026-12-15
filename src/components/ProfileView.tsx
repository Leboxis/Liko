import { memo } from 'react';
import {
  IconChevronRight,
  IconClock,
  IconDatabase,
  IconTrash,
} from '@tabler/icons-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { ThemeToggle } from '@/components/ThemeToggle';
import { formatBytes } from '@/lib/format';
import { useDriveStore } from '@/stores/driveStore';

export type ProfileSubView = 'hub' | 'recents' | 'storage' | 'trash';

interface ProfileViewProps {
  onOpenSubView: (sub: Exclude<ProfileSubView, 'hub'>) => void;
}

export const ProfileView = memo(function ProfileView({ onOpenSubView }: ProfileViewProps) {
  const profile = useDriveStore((s) => s.profile);
  const driveInfo = useDriveStore((s) => s.driveInfo);
  const trashCount = useDriveStore((s) => s.trashCount);

  const displayName = profile?.display_name || 'Mon compte kDrive';
  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const used = driveInfo?.used_size ?? 0;
  const total = driveInfo?.size ?? 0;
  const pct = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0;

  return (
    <div className="flex flex-col gap-4 px-3 pt-3 pb-28">
      {/* Identity Card */}
      <section className="rounded-[20px] border border-border-subtle bg-surface p-4 shadow-[var(--shadow-card)]">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar className="size-13">
              {profile?.avatar && <AvatarImage src={profile.avatar} alt={displayName} />}
              <AvatarFallback>{initials || 'LK'}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="truncate text-[16px] font-semibold tracking-[-0.02em] text-ink">
                {displayName}
              </p>
              <div className="mt-1 flex items-center gap-1.5">
                <Badge variant="pink">{driveInfo?.name || 'kDrive'}</Badge>
              </div>
            </div>
          </div>
          <ThemeToggle />
        </div>

        <Separator className="my-3.5" />

        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
              Espace utilisé
            </span>
            <span className="text-[12.5px] font-semibold text-ink tabular-data">
              {formatBytes(used)} / {total > 0 ? formatBytes(total) : '—'} ({pct}%)
            </span>
          </div>
          <Progress value={pct} />
        </div>
      </section>

      {/* Hub Navigation: Récents, Stockage, Corbeille */}
      <section className="flex flex-col gap-1.5">
        <span className="px-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
          Espaces & Outils
        </span>
        <div className="overflow-hidden rounded-[20px] border border-border-subtle bg-surface shadow-[var(--shadow-card)]">
          <HubRow
            icon={<IconClock size={20} stroke={1.75} className="text-[var(--accent-blue)]" />}
            iconBg="bg-[var(--badge-blue-bg)]"
            title="Récents"
            subtitle="Fichiers ajoutés et modifiés récemment"
            onClick={() => onOpenSubView('recents')}
          />
          <Separator />
          <HubRow
            icon={<IconDatabase size={20} stroke={1.75} className="text-[var(--accent-purple)]" />}
            iconBg="bg-[var(--badge-purple-bg)]"
            title="Stockage"
            subtitle="Répartition par type et fichiers volumineux"
            badge={`${pct}%`}
            onClick={() => onOpenSubView('storage')}
          />
          <Separator />
          <HubRow
            icon={<IconTrash size={20} stroke={1.75} className="text-[#EF4444]" />}
            iconBg="bg-[#EF4444]/12"
            title="Corbeille"
            subtitle="Restaurer ou supprimer définitivement"
            badge={trashCount > 0 ? String(trashCount) : undefined}
            onClick={() => onOpenSubView('trash')}
          />
        </div>
      </section>
    </div>
  );
});

function HubRow({
  icon,
  iconBg,
  title,
  subtitle,
  badge,
  onClick,
}: {
  icon: React.ReactNode;
  iconBg: string;
  title: string;
  subtitle: string;
  badge?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[64px] w-full items-center gap-3 px-4 py-3 text-left active:bg-surface-hover transition-colors cursor-pointer"
    >
      <span className={`flex size-10 shrink-0 items-center justify-center rounded-[12px] ${iconBg}`}>
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold tracking-[-0.01em] text-ink">{title}</p>
        <p className="truncate text-[12px] text-ink-secondary">{subtitle}</p>
      </div>
      {badge && <Badge variant="neutral">{badge}</Badge>}
      <IconChevronRight size={18} className="shrink-0 text-ink-muted" />
    </button>
  );
}
