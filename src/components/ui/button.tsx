import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-[14px] font-medium transition-[background-color,border-color,color,transform,opacity] duration-[90ms] active:scale-[0.96] disabled:pointer-events-none disabled:opacity-45 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--user-accent)]/40 [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-cta text-cta-ink',
        accent: 'bg-[var(--user-accent)] text-[var(--user-accent-ink)]',
        secondary: 'bg-tray text-ink border border-border-subtle',
        outline: 'bg-surface text-ink border border-border-default',
        ghost: 'text-ink-secondary active:bg-surface-hover',
        destructive: 'bg-danger-soft text-danger border border-danger-border',
      },
      size: {
        default: 'h-11 px-5',
        sm: 'h-9 px-3.5 text-[13px] rounded-full',
        lg: 'h-12 px-6 text-[15px] rounded-full',
        icon: 'size-11 rounded-full',
        'icon-sm': 'size-9 rounded-full hit-target',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';

export { Button, buttonVariants };
