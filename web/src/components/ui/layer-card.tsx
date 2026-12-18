import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Kumi LayerCard: two stacked sheets. The root is an elevated surface;
 * `LayerCardSecondary` is its header strip, and `LayerCardPrimary` is a
 * white (card) sheet with its own ring and rounded corners overlapping the
 * strip — the rounded top corners against the elevated root are the
 * layered look. Without Primary/Secondary children the root is a plain
 * surface card (content rendered directly).
 *
 * Custom composition on plain divs + card tokens (see DESIGN.md custom tier).
 */
const LAYER_CARD_SURFACE =
  "overflow-hidden rounded-lg bg-card shadow-xs ring-1 ring-input";
const LAYER_CARD_LAYERED =
  "flex w-full flex-col overflow-hidden rounded-lg bg-elevated ring-1 ring-border";
const LAYER_CARD_SECONDARY =
  "-my-2 flex shrink-0 items-center gap-2 bg-elevated p-4 text-sm font-medium text-muted-foreground";
const LAYER_CARD_PRIMARY =
  "relative flex shrink-0 flex-col gap-2 overflow-hidden rounded-lg bg-card p-4 ring-1 ring-border";

const LayerCardRoot = React.forwardRef<
  HTMLDivElement,
  React.ComponentProps<"div">
>(({ className, children, ...props }, ref) => {
  const hasLayers = React.Children.toArray(children).some(
    (child) =>
      React.isValidElement(child) &&
      (child.type === LayerCardPrimary ||
        child.type === LayerCardSecondary),
  );
  return (
    <div
      ref={ref}
      data-slot="layer-card"
      data-layered={hasLayers || undefined}
      className={cn(
        hasLayers ? LAYER_CARD_LAYERED : LAYER_CARD_SURFACE,
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
});
LayerCardRoot.displayName = "LayerCard";

const LayerCardSecondary = React.forwardRef<
  HTMLDivElement,
  React.ComponentProps<"div">
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    data-slot="layer-card-secondary"
    className={cn(LAYER_CARD_SECONDARY, className)}
    {...props}
  />
));
LayerCardSecondary.displayName = "LayerCardSecondary";

const LayerCardPrimary = React.forwardRef<
  HTMLDivElement,
  React.ComponentProps<"div">
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    data-slot="layer-card-primary"
    className={cn(LAYER_CARD_PRIMARY, className)}
    {...props}
  />
));
LayerCardPrimary.displayName = "LayerCardPrimary";

/** Compound access: <LayerCard.Secondary> / <LayerCard.Primary>. */
const LayerCard = Object.assign(LayerCardRoot, {
  Secondary: LayerCardSecondary,
  Primary: LayerCardPrimary,
});

export { LayerCard, LayerCardPrimary, LayerCardSecondary };
