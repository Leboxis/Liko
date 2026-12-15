import { memo } from 'react';
import { IconChevronRight } from '@tabler/icons-react';
import type { BreadcrumbNode } from '@/stores/driveTypes';

interface MobileBreadcrumbProps {
  crumbs: BreadcrumbNode[];
  onNavigate: (index: number) => void;
}

export const MobileBreadcrumb = memo(function MobileBreadcrumb({
  crumbs,
  onNavigate,
}: MobileBreadcrumbProps) {
  if (crumbs.length <= 1) return null;

  return (
    <nav
      aria-label="Fil d’Ariane"
      data-testid="mobile-breadcrumb"
      className="flex items-center gap-0.5 overflow-x-auto px-3 pt-2 pb-0.5 whitespace-nowrap"
    >
      {crumbs.map((node, idx) => {
        const isLast = idx === crumbs.length - 1;
        return (
          <div key={`${node.id}-${idx}`} className="flex items-center gap-0.5 shrink-0">
            {idx > 0 && <IconChevronRight size={13} className="text-ink-muted shrink-0" />}
            <button
              type="button"
              disabled={isLast}
              onClick={() => onNavigate(idx)}
              className={`rounded-full px-2 py-0.5 text-[11.5px] transition-colors max-w-[130px] truncate ${
                isLast
                  ? 'font-semibold text-ink bg-surface border border-border-subtle cursor-default'
                  : 'font-medium text-ink-secondary active:bg-surface-hover cursor-pointer'
              }`}
            >
              {node.name}
            </button>
          </div>
        );
      })}
    </nav>
  );
});
