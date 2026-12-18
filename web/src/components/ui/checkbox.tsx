"use client";

import * as React from "react";
import { Checkbox as BaseCheckbox } from "@base-ui/react/checkbox";
import { CheckIcon, MinusIcon } from "@phosphor-icons/react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const checkboxVariants = cva(
  "peer flex shrink-0 items-center justify-center rounded-[4px] bg-secondary text-primary-foreground ring-[1.5px] ring-input transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50 aria-invalid:ring-destructive data-[checked]:bg-primary data-[checked]:ring-primary data-[indeterminate]:bg-primary data-[indeterminate]:ring-primary data-disabled:opacity-50 [&_svg]:pointer-events-none",
  {
    variants: {
      size: {
        sm: "size-4 [&_svg]:size-3",
        base: "size-[18px] [&_svg]:size-3.5",
        lg: "size-5 [&_svg]:size-4",
      },
    },
    defaultVariants: { size: "base" },
  },
);

export type CheckboxProps = Omit<
  React.ComponentProps<typeof BaseCheckbox.Root>,
  "className"
> &
  VariantProps<typeof checkboxVariants> & { className?: string };

/**
 * Checkbox on Base UI. Composes with Field; `indeterminate` shows a minus
 * instead of the check (Base UI sets `data-indeterminate` on the root).
 */
const Checkbox = React.forwardRef<
  React.ElementRef<typeof BaseCheckbox.Root>,
  CheckboxProps
>(({ className, size, children, ...props }, ref) => (
  <BaseCheckbox.Root
    ref={ref}
    data-slot="checkbox"
    data-size={size ?? "base"}
    className={cn(checkboxVariants({ size }), className)}
    {...props}
  >
    <BaseCheckbox.Indicator data-slot="checkbox-indicator">
      <CheckIcon
        aria-hidden
        className="[[data-indeterminate]_&]:hidden"
      />
      <MinusIcon
        aria-hidden
        className="hidden [[data-indeterminate]_&]:block"
      />
    </BaseCheckbox.Indicator>
    {children}
  </BaseCheckbox.Root>
));
Checkbox.displayName = "Checkbox";

export { Checkbox, checkboxVariants };
