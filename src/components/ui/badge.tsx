import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium leading-[1.3] tabular-data whitespace-nowrap',
  {
    variants: {
      variant: {
        neutral: 'bg-[var(--badge-neutral-bg)] text-[var(--badge-neutral-ink)]',
        blue: 'bg-[var(--badge-blue-bg)] text-[var(--badge-blue-ink)]',
        purple: 'bg-[var(--badge-purple-bg)] text-[var(--badge-purple-ink)]',
        green: 'bg-[var(--badge-green-bg)] text-[var(--badge-green-ink)]',
        pink: 'bg-[var(--badge-pink-bg)] text-[var(--badge-pink-ink)]',
        amber: 'bg-[var(--badge-amber-bg)] text-[var(--badge-amber-ink)]',
        sky: 'bg-[var(--badge-sky-bg)] text-[var(--badge-sky-ink)]',
      },
    },
    defaultVariants: {
      variant: 'neutral',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
