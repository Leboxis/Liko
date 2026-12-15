import { memo, type ReactNode } from 'react';
import {
  IconAdjustmentsHorizontal,
  IconCheckbox,
  IconChevronLeft,
  IconDice5,
  IconLayoutGrid,
  IconList,
  IconSearch,
} from '@tabler/icons-react';
import { cn } from '@/lib/utils';

interface MobileHeaderProps {
  title: string;
  subtitle?: string;
  canGoBack?: boolean;
  onBack?: () => void;
  showSearch?: boolean;
  onOpenSearch?: () => void;
  viewMode?: 'grid' | 'list';
  onToggleViewMode?: () => void;
  hasActiveFilters?: boolean;
  onOpenFilters?: () => void;
  onRandomMedia?: () => void;
  pickingRandom?: boolean;
  selecting?: boolean;
  onToggleSelectMode?: () => void;
  rightSlot?: ReactNode;
}

export const MobileHeader = memo(function MobileHeader({
  title,
  subtitle,
  canGoBack = false,
  onBack,
  showSearch = false,
  onOpenSearch,
  viewMode,
  onToggleViewMode,
  hasActiveFilters = false,
  onOpenFilters,
  onRandomMedia,
  pickingRandom = false,
  selecting = false,
  onToggleSelectMode,
  rightSlot,
}: MobileHeaderProps) {
  return (
    <header className="liko-glass sticky top-0 z-20 shrink-0 border-b border-border-subtle safe-top">
      <div className="flex h-[54px] items-center justify-between gap-2 px-3">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          {canGoBack && onBack && (
            <button
              type="button"
              aria-label="Retour"
              onClick={onBack}
              className="flex size-10 shrink-0 items-center justify-center rounded-full text-ink active:scale-[0.92] active:bg-surface-hover transition-transform cursor-pointer"
            >
              <IconChevronLeft size={22} stroke={1.9} />
            </button>
          )}
          <div className="min-w-0 flex-1 pl-1">
            <h1 className="truncate text-[18px] font-semibold leading-tight tracking-[-0.025em] text-ink">
              {title}
            </h1>
            {subtitle && (
              <p className="truncate text-[11px] font-medium text-ink-secondary tabular-data">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {onRandomMedia && (
            <button
              type="button"
              aria-label="Média aléatoire"
              disabled={pickingRandom}
              onClick={onRandomMedia}
              className="flex size-9 items-center justify-center rounded-full bg-tray border border-border-subtle text-ink-secondary active:scale-[0.94] transition-transform cursor-pointer disabled:opacity-50"
            >
              <IconDice5 size={17} stroke={1.75} className={pickingRandom ? 'animate-spin' : undefined} />
            </button>
          )}
          {onToggleSelectMode && (
            <button
              type="button"
              aria-label={selecting ? 'Quitter la sélection' : 'Sélection multiple'}
              onClick={onToggleSelectMode}
              className={cn(
                'flex size-9 items-center justify-center rounded-full border active:scale-[0.94] transition-transform cursor-pointer',
                selecting
                  ? 'bg-[var(--user-accent)]/14 border-[var(--user-accent)]/40 text-[var(--user-accent)]'
                  : 'bg-tray border-border-subtle text-ink-secondary',
              )}
            >
              <IconCheckbox size={17} stroke={1.75} />
            </button>
          )}
          {showSearch && onOpenSearch && (
            <button
              type="button"
              aria-label="Rechercher"
              onClick={onOpenSearch}
              className="flex size-9 items-center justify-center rounded-full bg-tray border border-border-subtle text-ink-secondary active:scale-[0.94] transition-transform cursor-pointer"
            >
              <IconSearch size={17} stroke={1.75} />
            </button>
          )}
          {onOpenFilters && (
            <button
              type="button"
              aria-label="Trier et filtrer"
              onClick={onOpenFilters}
              className={cn(
                'relative flex size-9 items-center justify-center rounded-full border text-ink-secondary active:scale-[0.94] transition-transform cursor-pointer',
                hasActiveFilters
                  ? 'bg-[var(--user-accent)]/14 border-[var(--user-accent)]/35 text-[var(--user-accent)]'
                  : 'bg-tray border-border-subtle',
              )}
            >
              <IconAdjustmentsHorizontal size={17} stroke={1.75} />
              {hasActiveFilters && (
                <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-[var(--user-accent)]" />
              )}
            </button>
          )}
          {viewMode && onToggleViewMode && (
            <button
              type="button"
              aria-label={viewMode === 'grid' ? 'Vue liste' : 'Vue grille'}
              onClick={onToggleViewMode}
              className="flex size-9 items-center justify-center rounded-full bg-tray border border-border-subtle text-ink-secondary active:scale-[0.94] transition-transform cursor-pointer"
            >
              {viewMode === 'grid' ? (
                <IconList size={17} stroke={1.75} />
              ) : (
                <IconLayoutGrid size={17} stroke={1.75} />
              )}
            </button>
          )}
          {rightSlot}
        </div>
      </div>
    </header>
  );
});
