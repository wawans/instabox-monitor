import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1.5 overflow-hidden rounded-md border px-1.5 py-0.5 text-xs font-medium whitespace-nowrap transition-all [&>svg]:pointer-events-none [&_svg]:size-3",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-transparent bg-secondary text-secondary-foreground",
        neutral: "border-transparent bg-muted text-muted-foreground",
        outline: "border-border bg-transparent text-foreground",
        beta: "border-dashed border-info/50 bg-info-tint text-info-tint-foreground",
        destructive:
          "border-transparent bg-destructive text-destructive-foreground",
        info: "border-transparent bg-info-tint text-info-tint-foreground",
        success:
          "border-transparent bg-success-tint text-success-tint-foreground",
        warning:
          "border-transparent bg-warning-tint text-warning-tint-foreground",
        danger:
          "border-transparent bg-destructive-tint text-destructive-tint-foreground",
        error:
          "border-transparent bg-destructive-tint text-destructive-tint-foreground",
      },
      appearance: {
        filled: "",
        dot: "border-border bg-card text-foreground",
      },
    },
    defaultVariants: {
      variant: "secondary",
      appearance: "filled",
    },
  },
);

type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>["variant"]>;

const DOT_COLORS: Record<BadgeVariant, string> = {
  default: "bg-primary",
  secondary: "bg-muted-foreground",
  neutral: "bg-muted-foreground",
  outline: "bg-muted-foreground",
  beta: "bg-info",
  destructive: "bg-destructive",
  info: "bg-info",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-destructive",
  error: "bg-destructive",
};

export interface BadgeProps
  extends Omit<React.ComponentProps<"span">, "className">,
    VariantProps<typeof badgeVariants> {
  className?: string;
  /** Optional leading icon (ignored when `appearance="dot"`). */
  icon?: React.ReactNode;
}

function Badge({
  className,
  variant = "secondary",
  appearance = "filled",
  icon,
  children,
  ...props
}: BadgeProps) {
  const resolvedVariant = variant ?? "secondary";
  const resolvedAppearance = appearance ?? "filled";

  return (
    <span
      data-slot="badge"
      data-variant={resolvedVariant}
      data-appearance={resolvedAppearance}
      className={cn(
        badgeVariants({ variant: resolvedVariant, appearance: resolvedAppearance }),
        className,
      )}
      {...props}
    >
      {resolvedAppearance === "dot" ? (
        <span
          aria-hidden
          data-slot="badge-dot"
          className={cn(
            "size-1.5 shrink-0 rounded-full",
            DOT_COLORS[resolvedVariant],
          )}
        />
      ) : (
        icon
      )}
      {children}
    </span>
  );
}

export { Badge, badgeVariants };
