import { memo, useState, type ReactNode } from 'react';
import {
  IconAdjustmentsHorizontal,
  IconCheckbox,
  IconChevronLeft,
  IconDice5,
  IconDots,
  IconLayoutGrid,
  IconList,
  IconSearch,
  IconTrashX,
} from '@tabler/icons-react';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Separator } from '@/components/ui/separator';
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
  onEmptyTrash?: () => void;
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
  onEmptyTrash,
  rightSlot,
}: MobileHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  const hasOverflowMenu = Boolean(onOpenFilters || onToggleSelectMode || onEmptyTrash);

  return (
    <>
      <header className="liko-glass sticky top-0 z-20 shrink-0 border-b border-border-subtle safe-top">
        <div className="flex h-[58px] items-center justify-between gap-2 px-3">
          <div className="flex min-w-0 flex-1 items-center gap-1">
            {canGoBack && onBack && (
              <button
                type="button"
                aria-label="Retour"
                onClick={onBack}
                className="hit-target focus-ring flex size-11 shrink-0 items-center justify-center rounded-full text-ink active:scale-[0.92] active:bg-surface-hover transition-transform duration-[90ms] cursor-pointer"
              >
                <IconChevronLeft size={24} stroke={1.9} />
              </button>
            )}
            <div className="min-w-0 flex-1 pl-1">
              <h1 className="truncate text-[20px] font-semibold leading-tight tracking-[-0.025em] text-ink">
                {title}
              </h1>
              {subtitle && (
                <p className="truncate text-[12px] font-medium text-ink-secondary tabular-data">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {viewMode && onToggleViewMode && (
              <button
                type="button"
                aria-label={viewMode === 'grid' ? 'Vue liste' : 'Vue grille'}
                onClick={onToggleViewMode}
                className="hit-target focus-ring flex size-11 items-center justify-center rounded-full bg-tray border border-border-default text-ink active:scale-[0.94] transition-transform duration-[90ms] cursor-pointer"
              >
                {viewMode === 'grid' ? (
                  <IconList size={20} stroke={1.85} />
                ) : (
                  <IconLayoutGrid size={20} stroke={1.85} />
                )}
              </button>
            )}
            {showSearch && onOpenSearch && (
              <button
                type="button"
                aria-label="Rechercher"
                onClick={onOpenSearch}
                className="hit-target focus-ring flex size-11 items-center justify-center rounded-full bg-tray border border-border-default text-ink active:scale-[0.94] transition-transform duration-[90ms] cursor-pointer"
              >
                <IconSearch size={20} stroke={1.85} />
              </button>
            )}
            {onRandomMedia && (
              <button
                type="button"
                aria-label="Ouvrir un média aléatoire"
                onClick={onRandomMedia}
                className="hit-target focus-ring flex size-11 items-center justify-center rounded-full bg-tray border border-border-default text-ink active:scale-[0.94] transition-transform duration-[90ms] cursor-pointer"
              >
                <IconDice5 size={20} className={pickingRandom ? 'animate-pulse' : undefined} />
              </button>
            )}
            {hasOverflowMenu && (
              <button
                type="button"
                aria-label="Options"
                onClick={() => setMenuOpen(true)}
                className={cn(
                  'hit-target focus-ring relative flex size-11 items-center justify-center rounded-full border active:scale-[0.94] transition-transform duration-[90ms] cursor-pointer',
                  hasActiveFilters || selecting
                    ? 'bg-[var(--user-accent)]/14 border-[var(--user-accent)]/40 text-[var(--user-accent-text)]'
                    : 'bg-tray border-border-default text-ink',
                )}
              >
                <IconDots size={20} stroke={1.9} />
                {(hasActiveFilters || selecting) && (
                  <span className="absolute right-2 top-2 size-2 rounded-full bg-[var(--user-accent)]" />
                )}
              </button>
            )}
            {rightSlot}
          </div>
        </div>
      </header>

      <Drawer open={menuOpen} onOpenChange={setMenuOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Options</DrawerTitle>
          </DrawerHeader>
          <div className="flex flex-col gap-1 px-4 pb-6">
            {onOpenFilters && (
              <MenuRow
                icon={<IconAdjustmentsHorizontal size={20} />}
                label={hasActiveFilters ? 'Trier et filtrer (actifs)' : 'Trier et filtrer'}
                accent={hasActiveFilters}
                onClick={() => {
                  setMenuOpen(false);
                  onOpenFilters();
                }}
              />
            )}
            {onToggleSelectMode && (
              <MenuRow
                icon={<IconCheckbox size={20} />}
                label={selecting ? 'Quitter la sélection multiple' : 'Sélection multiple'}
                accent={selecting}
                onClick={() => {
                  onToggleSelectMode();
                  setMenuOpen(false);
                }}
              />
            )}
            {onEmptyTrash && (
              <>
                <Separator className="my-1.5" />
                <MenuRow
                  icon={<IconTrashX size={20} />}
                  label="Vider la corbeille"
                  destructive
                  onClick={() => {
                    setMenuOpen(false);
                    onEmptyTrash();
                  }}
                />
              </>
            )}
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
});

function MenuRow({
  icon,
  label,
  accent = false,
  destructive = false,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  accent?: boolean;
  destructive?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'focus-ring flex min-h-[52px] w-full items-center gap-3 rounded-squircle px-4 text-[15px] font-medium active:bg-surface-hover transition-colors cursor-pointer',
        destructive ? 'text-danger' : accent ? 'text-[var(--user-accent-text)]' : 'text-ink',
      )}
    >
      <span className={destructive ? 'text-danger' : accent ? 'text-[var(--user-accent-text)]' : 'text-ink-secondary'}>
        {icon}
      </span>
      <span>{label}</span>
    </button>
  );
}
