"use client";

import * as React from "react";
import { Switch as BaseSwitch } from "@base-ui/react/switch";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

/**
 * Squircle switch: lightly-rounded track (`rounded-[5px]`, not a pill) with a
 * thumb that fills the track height and slides by its own width across the
 * sm/base/lg scale.
 */
const switchVariants = cva(
  "peer relative inline-flex shrink-0 cursor-pointer items-center rounded-[5px] bg-accent ring-1 ring-input transition-colors outline-none focus-visible:ring-[1.5px] focus-visible:ring-ring/50 data-disabled:cursor-not-allowed data-disabled:opacity-50",
  {
    variants: {
      variant: {
        default:
          "data-[checked]:bg-primary data-[checked]:ring-[color-mix(in_oklch,var(--primary),black_10%)]",
        neutral: "data-[checked]:bg-foreground data-[checked]:ring-foreground",
      },
      size: {
        sm: "h-4 w-8",
        base: "h-[18px] w-9",
        lg: "h-5 w-10",
      },
    },
    defaultVariants: { variant: "default", size: "base" },
  },
);

const thumbVariants = cva(
  "pointer-events-none block shrink-0 rounded-[4px] bg-card shadow-sm ring-1 ring-input transition-transform",
  {
    variants: {
      size: {
        // Thumb fills track height; slide distance = thumb width.
        sm: "h-full w-4 data-[checked]:translate-x-4",
        base: "h-full w-[18px] data-[checked]:translate-x-[18px]",
        lg: "h-full w-5 data-[checked]:translate-x-5",
      },
    },
    defaultVariants: { size: "base" },
  },
);

export type SwitchProps = Omit<
  React.ComponentProps<typeof BaseSwitch.Root>,
  "className"
> &
  VariantProps<typeof switchVariants> & { className?: string };

/**
 * Switch on Base UI. Pairs with Field's `controlFirst` layout:
 * <Field label="…" description="…" controlFirst><Switch/></Field>
 */
const Switch = React.forwardRef<
  React.ElementRef<typeof BaseSwitch.Root>,
  SwitchProps
>(({ className, variant, size, ...props }, ref) => (
  <BaseSwitch.Root
    ref={ref}
    data-slot="switch"
    data-variant={variant ?? "default"}
    data-size={size ?? "base"}
    className={cn(switchVariants({ variant, size }), className)}
    {...props}
  >
    <BaseSwitch.Thumb
      data-slot="switch-thumb"
      className={thumbVariants({ size })}
    />
  </BaseSwitch.Root>
));
Switch.displayName = "Switch";

export { Switch, switchVariants, thumbVariants };
