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

  const hasOverflowMenu = Boolean(
    onOpenFilters || onToggleViewMode || onToggleSelectMode || onRandomMedia || onEmptyTrash,
  );

  return (
    <>
      <header className="liko-glass sticky top-0 z-20 shrink-0 border-b border-border-subtle safe-top">
        <div className="flex h-[54px] items-center justify-between gap-2 px-3">
          <div className="flex min-w-0 flex-1 items-center gap-1">
            {canGoBack && onBack && (
              <button
                type="button"
                aria-label="Retour"
                onClick={onBack}
                className="hit-target focus-ring flex size-10 shrink-0 items-center justify-center rounded-full text-ink active:scale-[0.92] active:bg-surface-hover transition-transform duration-[90ms] cursor-pointer"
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

          <div className="flex shrink-0 items-center gap-1.5">
            {showSearch && onOpenSearch && (
              <button
                type="button"
                aria-label="Rechercher"
                onClick={onOpenSearch}
                className="hit-target focus-ring flex size-10 items-center justify-center rounded-full bg-tray border border-border-default text-ink active:scale-[0.94] transition-transform duration-[90ms] cursor-pointer"
              >
                <IconSearch size={18} stroke={1.85} />
              </button>
            )}
            {hasOverflowMenu && (
              <button
                type="button"
                aria-label="Options d’affichage"
                onClick={() => setMenuOpen(true)}
                className={cn(
                  'hit-target focus-ring relative flex size-10 items-center justify-center rounded-full border active:scale-[0.94] transition-transform duration-[90ms] cursor-pointer',
                  hasActiveFilters || selecting
                    ? 'bg-[var(--user-accent)]/14 border-[var(--user-accent)]/40 text-[var(--user-accent-text)]'
                    : 'bg-tray border-border-default text-ink',
                )}
              >
                <IconDots size={19} stroke={1.9} />
                {(hasActiveFilters || selecting) && (
                  <span className="absolute right-2 top-2 size-1.5 rounded-full bg-[var(--user-accent)]" />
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
            {viewMode && onToggleViewMode && (
              <MenuRow
                icon={viewMode === 'grid' ? <IconList size={19} /> : <IconLayoutGrid size={19} />}
                label={viewMode === 'grid' ? 'Passer en vue liste' : 'Passer en vue grille'}
                onClick={() => {
                  onToggleViewMode();
                  setMenuOpen(false);
                }}
              />
            )}
            {onOpenFilters && (
              <MenuRow
                icon={<IconAdjustmentsHorizontal size={19} />}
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
                icon={<IconCheckbox size={19} />}
                label={selecting ? 'Quitter la sélection multiple' : 'Sélection multiple'}
                accent={selecting}
                onClick={() => {
                  onToggleSelectMode();
                  setMenuOpen(false);
                }}
              />
            )}
            {onRandomMedia && (
              <MenuRow
                icon={<IconDice5 size={19} className={pickingRandom ? 'animate-pulse' : undefined} />}
                label="Ouvrir un média aléatoire"
                onClick={() => {
                  setMenuOpen(false);
                  onRandomMedia();
                }}
              />
            )}
            {onEmptyTrash && (
              <>
                <Separator className="my-1.5" />
                <MenuRow
                  icon={<IconTrashX size={19} />}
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
        'focus-ring flex min-h-[48px] w-full items-center gap-3 rounded-squircle px-3.5 text-[14.5px] font-medium active:bg-surface-hover transition-colors cursor-pointer',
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
