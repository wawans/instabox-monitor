import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

/**
 * Layered surface stack:
 * page (canvas) > Card (base) > CardSecondary (elevated).
 * Flat surfaces are separated by a hairline ring, never shadows.
 */
const cardVariants = cva("text-card-foreground", {
  variants: {
    variant: {
      base: "bg-card ring-1 ring-border",
      secondary: "bg-elevated ring-1 ring-border",
      recessed: "bg-recessed ring-1 ring-border",
    },
  },
  defaultVariants: { variant: "base" },
});

function Card({
  className,
  variant,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof cardVariants>) {
  return (
    <div
      data-slot="card"
      data-variant={variant ?? "base"}
      className={cn("rounded-lg", cardVariants({ variant }), className)}
      {...props}
    />
  );
}

function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        "grid auto-rows-min items-start gap-1 px-4 pt-4 has-data-[slot=card-action]:grid-cols-[1fr_auto]",
        className,
      )}
      {...props}
    />
  );
}

function CardTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-title"
      className={cn("text-sm leading-snug font-semibold", className)}
      {...props}
    />
  );
}

function CardDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-description"
      className={cn("text-xs leading-relaxed text-muted-foreground", className)}
      {...props}
    />
  );
}

function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-action"
      className={cn("col-start-2 row-span-2 row-start-1 self-start", className)}
      {...props}
    />
  );
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-content"
      className={cn("px-4 pb-4", className)}
      {...props}
    />
  );
}

function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-footer"
      className={cn(
        "flex items-center gap-2 px-4 pb-4 pt-3 ring-1 ring-border",
        className,
      )}
      {...props}
    />
  );
}

/** Optional nested elevated layer inside a Card. */
function CardSecondary({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-secondary"
      className={cn(
        "rounded-md bg-elevated text-card-foreground ring-1 ring-border",
        className,
      )}
      {...props}
    />
  );
}

export {
  Card,
  CardHeader,
  CardFooter,
  CardTitle,
  CardAction,
  CardDescription,
  CardContent,
  CardSecondary,
  cardVariants,
};
