"use client";

import * as React from "react";
import { Button as BaseButton } from "@base-ui/react/button";
import { ArrowsClockwiseIcon } from "@phosphor-icons/react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

/**
 * Kumi button bevel/emboss treatment (primary, info, success, warning &
 * destructive — the solid emphasis variants): a vertical gradient
 * (15% white-mixed at the top → solid at the bottom), a 1px inset highlight
 * along the top edge (30% white-mixed), and a 1px edge ring darkened 10%
 * toward black. Hover lightens the gradient's top stop to the 30% mix.
 * Secondary flats get a crisp `--input` ring + `shadow-xs`.
 */
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-1.5 font-medium whitespace-nowrap shadow-xs transition-[color,background,box-shadow] outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        primary:
          "bg-linear-to-b from-[color-mix(in_oklch,var(--primary),white_15%)] to-primary text-primary-foreground ring-1 ring-[color-mix(in_oklch,var(--primary),black_10%)] shadow-[inset_0_1px_0_0_color-mix(in_oklch,var(--primary),white_30%),0_1px_2px_0_rgb(0_0_0/0.05)] hover:from-[color-mix(in_oklch,var(--primary),white_30%)] focus-visible:ring-[color-mix(in_oklch,var(--primary),black_10%)]",
        secondary:
          "bg-secondary text-secondary-foreground ring-1 ring-input hover:bg-muted",
        info: "bg-linear-to-b from-[color-mix(in_oklch,var(--info),white_15%)] to-info text-info-foreground ring-1 ring-[color-mix(in_oklch,var(--info),black_10%)] shadow-[inset_0_1px_0_0_color-mix(in_oklch,var(--info),white_30%),0_1px_2px_0_rgb(0_0_0/0.05)] hover:from-[color-mix(in_oklch,var(--info),white_30%)] focus-visible:ring-[color-mix(in_oklch,var(--info),black_10%)]",
        success:
          "bg-linear-to-b from-[color-mix(in_oklch,var(--success),white_15%)] to-success text-success-foreground ring-1 ring-[color-mix(in_oklch,var(--success),black_10%)] shadow-[inset_0_1px_0_0_color-mix(in_oklch,var(--success),white_30%),0_1px_2px_0_rgb(0_0_0/0.05)] hover:from-[color-mix(in_oklch,var(--success),white_30%)] focus-visible:ring-[color-mix(in_oklch,var(--success),black_10%)]",
        warning:
          "bg-linear-to-b from-[color-mix(in_oklch,var(--warning),white_15%)] to-warning text-warning-foreground ring-1 ring-[color-mix(in_oklch,var(--warning),black_10%)] shadow-[inset_0_1px_0_0_color-mix(in_oklch,var(--warning),white_30%),0_1px_2px_0_rgb(0_0_0/0.05)] hover:from-[color-mix(in_oklch,var(--warning),white_30%)] focus-visible:ring-[color-mix(in_oklch,var(--warning),black_10%)]",
        ghost:
          "text-foreground shadow-none hover:bg-accent hover:text-accent-foreground",
        destructive:
          "bg-linear-to-b from-[color-mix(in_oklch,var(--destructive),white_15%)] to-destructive text-destructive-foreground ring-1 ring-[color-mix(in_oklch,var(--destructive),black_10%)] shadow-[inset_0_1px_0_0_color-mix(in_oklch,var(--destructive),white_30%),0_1px_2px_0_rgb(0_0_0/0.05)] hover:from-[color-mix(in_oklch,var(--destructive),white_30%)] focus-visible:ring-[color-mix(in_oklch,var(--destructive),black_10%)]",
        "secondary-destructive":
          "bg-secondary text-destructive-tint-foreground ring-1 ring-input hover:bg-destructive-tint",
        outline:
          "bg-transparent text-foreground ring-1 ring-input hover:bg-accent",
      },
      size: {
        xs: "h-6 px-2 text-xs",
        sm: "h-8 px-2.5 text-xs",
        base: "h-9 px-3.5 text-sm",
        lg: "h-10 px-4 text-sm",
      },
      shape: {
        base: "rounded-md",
        square: "rounded-md",
        circle: "rounded-full",
      },
    },
    compoundVariants: [
      { shape: ["square", "circle"], size: "xs", class: "w-6 px-0" },
      { shape: ["square", "circle"], size: "sm", class: "w-8 px-0" },
      { shape: ["square", "circle"], size: "base", class: "w-9 px-0" },
      { shape: ["square", "circle"], size: "lg", class: "w-10 px-0" },
    ],
    defaultVariants: {
      variant: "secondary",
      size: "base",
      shape: "base",
    },
  },
);

export interface ButtonProps
  extends Omit<React.ComponentProps<typeof BaseButton>, "className">,
    VariantProps<typeof buttonVariants> {
  className?: string;
  /** Shows a spinner and disables interaction while loading. */
  loading?: boolean;
  /** Icon rendered before children. Ignored while `loading`. */
  icon?: React.ReactNode;
}

const Button = React.forwardRef<React.ElementRef<typeof BaseButton>, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      shape,
      loading = false,
      icon,
      disabled,
      children,
      render,
      nativeButton,
      type = "button",
      ...props
    },
    ref,
  ) => {
    const isDisabled = Boolean(disabled || loading);

    // When a custom element is rendered via Base UI's `render` prop (e.g. an
    // <a>), Base UI must not force native-button semantics onto it.
    const resolvedNativeButton = render
      ? (nativeButton ?? false)
      : nativeButton;

    return (
      <BaseButton
        ref={ref}
        type={render ? undefined : type}
        nativeButton={resolvedNativeButton}
        render={render}
        disabled={isDisabled}
        aria-disabled={isDisabled || undefined}
        data-slot="button"
        data-variant={variant ?? "secondary"}
        data-size={size ?? "base"}
        data-shape={shape ?? "base"}
        data-loading={loading || undefined}
        className={cn(buttonVariants({ variant, size, shape }), className)}
        {...props}
      >
        {loading ? (
          <ArrowsClockwiseIcon className="animate-spin" aria-hidden />
        ) : (
          icon
        )}
        {children}
      </BaseButton>
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
