import * as React from 'react';
import * as SwitchPrimitives from '@radix-ui/react-switch';
import { cn } from '@/lib/utils';

const Switch = React.forwardRef<
  React.ComponentRef<typeof SwitchPrimitives.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitives.Root>
>(({ className, ...props }, ref) => (
  <SwitchPrimitives.Root
    className={cn(
      'peer inline-flex h-[28px] w-[48px] shrink-0 cursor-pointer items-center rounded-full border border-border-subtle bg-tray p-[2px] transition-colors duration-150 data-[state=checked]:bg-[var(--user-accent)] data-[state=checked]:border-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--user-accent)]/40 disabled:cursor-not-allowed disabled:opacity-50',
      className,
    )}
    {...props}
    ref={ref}
  >
    <SwitchPrimitives.Thumb
      className={cn(
        'pointer-events-none block size-[22px] rounded-full bg-white shadow-xs transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] data-[state=checked]:translate-x-[20px] data-[state=unchecked]:translate-x-0',
      )}
    />
  </SwitchPrimitives.Root>
));
Switch.displayName = SwitchPrimitives.Root.displayName;

export { Switch };
