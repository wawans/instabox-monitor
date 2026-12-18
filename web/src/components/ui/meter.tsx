"use client";

import * as React from "react";
import { Meter as BaseMeter } from "@base-ui/react/meter";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const meterIndicatorVariants = cva("h-full transition-[width] duration-300", {
  variants: {
    variant: {
      primary: "bg-primary",
      info: "bg-info",
      success: "bg-success",
      warning: "bg-warning",
      destructive: "bg-destructive",
    },
  },
  defaultVariants: { variant: "primary" },
});

export interface MeterProps
  extends Omit<React.ComponentProps<typeof BaseMeter.Root>, "className"> {
  className?: string;
  /** Optional heading rendered above the track (label left, value right). */
  label?: React.ReactNode;
  /** Show the formatted value readout next to the label (default true). */
  showValue?: boolean;
  /** Custom formatted value string overriding the default percentage readout. */
  customValue?: React.ReactNode;
  indicatorClassName?: string;
  variant?: VariantProps<typeof meterIndicatorVariants>["variant"];
}

/**
 * Meter on Base UI — a gauge (e.g. storage quota) with min/max/value
 * semantics, distinct from Progress (task completion). Pass `label` for the
 * label/value header; `value` is required by the primitive.
 */
const Meter = React.forwardRef<
  React.ElementRef<typeof BaseMeter.Root>,
  MeterProps
>(
  (
    {
      className,
      label,
      showValue = true,
      customValue,
      indicatorClassName,
      variant,
      value,
      children,
      ...props
    },
    ref,
  ) => (
    <BaseMeter.Root
      ref={ref}
      value={value}
      data-slot="meter"
      data-variant={variant ?? "primary"}
      className={cn("flex w-full flex-col gap-1.5", className)}
      {...props}
    >
      {label != null && (
        <div className="flex items-center justify-between gap-2">
          <BaseMeter.Label
            data-slot="meter-label"
            className="text-sm font-medium"
          >
            {label}
          </BaseMeter.Label>
          {showValue &&
            (customValue != null ? (
              <span
                data-slot="meter-value"
                className="text-xs text-muted-foreground tabular-nums"
              >
                {customValue}
              </span>
            ) : (
              <BaseMeter.Value
                data-slot="meter-value"
                className="text-xs text-muted-foreground tabular-nums"
              />
            ))}
        </div>
      )}
      <BaseMeter.Track
        data-slot="meter-track"
        className="h-2 w-full overflow-hidden rounded-full bg-muted"
      >
        <BaseMeter.Indicator
          data-slot="meter-indicator"
          data-variant={variant ?? "primary"}
          className={cn(
            meterIndicatorVariants({ variant }),
            indicatorClassName,
          )}
        />
      </BaseMeter.Track>
      {children}
    </BaseMeter.Root>
  ),
);
Meter.displayName = "Meter";

export { Meter, meterIndicatorVariants };
