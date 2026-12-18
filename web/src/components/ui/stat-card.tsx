import * as React from "react";
import {
  MinusIcon,
  TrendDownIcon,
  TrendUpIcon,
} from "@phosphor-icons/react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const statCardVariants = cva(
  "group/stat-card flex flex-col rounded-lg text-card-foreground",
  {
    variants: {
      variant: {
        base: "bg-card ring-1 ring-border",
        secondary: "bg-elevated ring-1 ring-border",
        recessed: "bg-recessed ring-1 ring-border",
      },
      density: {
        default: "gap-2 p-4",
        compact: "gap-1.5 p-3",
      },
    },
    defaultVariants: {
      variant: "base",
      density: "default",
    },
  },
);

export interface StatCardProps
  extends React.ComponentProps<"div">,
    VariantProps<typeof statCardVariants> {}

function StatCard({
  className,
  variant = "base",
  density = "default",
  ...props
}: StatCardProps) {
  const resolvedVariant = variant ?? "base";
  const resolvedDensity = density ?? "default";

  return (
    <div
      data-slot="stat-card"
      data-variant={resolvedVariant}
      data-density={resolvedDensity}
      className={cn(
        statCardVariants({
          variant: resolvedVariant,
          density: resolvedDensity,
        }),
        className,
      )}
      {...props}
    />
  );
}

function StatCardHeader({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="stat-card-header"
      className={cn(
        "flex items-center justify-between gap-2 [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

function StatCardLabel({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="stat-card-label"
      className={cn("text-xs font-medium text-muted-foreground", className)}
      {...props}
    />
  );
}

const statCardValueVariants = cva(
  "font-semibold tracking-tight tabular-nums text-foreground leading-none",
  {
    variants: {
      density: {
        default: "text-2xl",
        compact: "text-xl",
      },
    },
  },
);

export interface StatCardValueProps
  extends React.ComponentProps<"div">,
    VariantProps<typeof statCardValueVariants> {}

function StatCardValue({
  className,
  density,
  ...props
}: StatCardValueProps) {
  return (
    <div
      data-slot="stat-card-value"
      data-density={density ?? undefined}
      className={cn(
        density
          ? statCardValueVariants({ density })
          : "text-2xl font-semibold tracking-tight tabular-nums text-foreground leading-none group-data-[density=compact]/stat-card:text-xl",
        className,
      )}
      {...props}
    />
  );
}

const statCardDeltaVariants = cva(
  "inline-flex w-fit shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium tabular-nums whitespace-nowrap [&_svg]:size-3 [&_svg]:shrink-0",
  {
    variants: {
      tone: {
        positive: "bg-success-tint text-success-tint-foreground",
        negative: "bg-destructive-tint text-destructive-tint-foreground",
        neutral: "bg-muted text-muted-foreground",
      },
    },
    defaultVariants: {
      tone: "neutral",
    },
  },
);

export type StatCardTrend = "up" | "down" | "neutral";
export type StatCardTone = NonNullable<
  VariantProps<typeof statCardDeltaVariants>["tone"]
>;

const DEFAULT_TONE_BY_TREND: Record<StatCardTrend, StatCardTone> = {
  up: "positive",
  down: "negative",
  neutral: "neutral",
};

export interface StatCardDeltaProps
  extends React.ComponentProps<"span">,
    VariantProps<typeof statCardDeltaVariants> {
  /** Direction arrow shown alongside the delta value. */
  trend?: StatCardTrend;
  /** Semantic color tone; defaults to `up -> positive`, `down -> negative`, `neutral -> neutral`. */
  tone?: StatCardTone;
  /** Render the leading directional Phosphor icon. */
  showIcon?: boolean;
}

function StatCardDelta({
  className,
  trend = "neutral",
  tone,
  showIcon = true,
  children,
  ...props
}: StatCardDeltaProps) {
  const resolvedTrend = trend ?? "neutral";
  const resolvedTone = tone ?? DEFAULT_TONE_BY_TREND[resolvedTrend];

  return (
    <span
      data-slot="stat-card-delta"
      data-trend={resolvedTrend}
      data-tone={resolvedTone}
      className={cn(statCardDeltaVariants({ tone: resolvedTone }), className)}
      {...props}
    >
      {showIcon && resolvedTrend === "up" && (
        <TrendUpIcon aria-hidden weight="bold" />
      )}
      {showIcon && resolvedTrend === "down" && (
        <TrendDownIcon aria-hidden weight="bold" />
      )}
      {showIcon && resolvedTrend === "neutral" && (
        <MinusIcon aria-hidden weight="bold" />
      )}
      {children}
    </span>
  );
}

function StatCardDescription({
  className,
  ...props
}: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="stat-card-description"
      className={cn("text-xs text-muted-foreground", className)}
      {...props}
    />
  );
}

export type StatCardSparklineTone =
  | "primary"
  | "success"
  | "warning"
  | "destructive"
  | "info"
  | "muted";

const SPARKLINE_TONE_CLASSES: Record<
  StatCardSparklineTone,
  { stroke: string; fill: string }
> = {
  primary: {
    stroke: "stroke-primary",
    fill: "fill-primary/15",
  },
  success: {
    stroke: "stroke-success",
    fill: "fill-success/15",
  },
  warning: {
    stroke: "stroke-warning",
    fill: "fill-warning/15",
  },
  destructive: {
    stroke: "stroke-destructive",
    fill: "fill-destructive/15",
  },
  info: {
    stroke: "stroke-info",
    fill: "fill-info/15",
  },
  muted: {
    stroke: "stroke-muted-foreground",
    fill: "fill-muted-foreground/15",
  },
};

const SPARKLINE_VIEWBOX_WIDTH = 120;

function formatCoord(value: number): number {
  return Number(value.toFixed(2));
}

function buildSparklinePaths(
  data: number[],
  width: number,
  height: number,
): { linePath: string; areaPath: string } | null {
  const points = data.filter((value) => Number.isFinite(value));
  if (points.length === 0) return null;

  const padX = 1.5;
  const padY = Math.min(2.5, height / 4);
  const plotWidth = Math.max(1, width - padX * 2);
  const plotHeight = Math.max(1, height - padY * 2);
  const midY = formatCoord(padY + plotHeight / 2);

  if (points.length === 1) {
    const startX = formatCoord(padX);
    const endX = formatCoord(width - padX);
    const bottomY = formatCoord(height);
    const linePath = `M ${startX} ${midY} L ${endX} ${midY}`;
    const areaPath = `${linePath} L ${endX} ${bottomY} L ${startX} ${bottomY} Z`;
    return { linePath, areaPath };
  }

  let min = points[0];
  let max = points[0];
  for (let i = 1; i < points.length; i += 1) {
    if (points[i] < min) min = points[i];
    if (points[i] > max) max = points[i];
  }
  const range = max - min;

  const coords = points.map((value, index) => {
    const x = formatCoord(padX + (index / (points.length - 1)) * plotWidth);
    const y =
      range === 0
        ? midY
        : formatCoord(padY + (1 - (value - min) / range) * plotHeight);
    return { x, y };
  });

  const linePath = coords
    .map((pt, index) => `${index === 0 ? "M" : "L"} ${pt.x} ${pt.y}`)
    .join(" ");
  const firstX = coords[0].x;
  const lastX = coords[coords.length - 1].x;
  const bottomY = formatCoord(height);
  const areaPath = `${linePath} L ${lastX} ${bottomY} L ${firstX} ${bottomY} Z`;

  return { linePath, areaPath };
}

export interface StatCardSparklineProps
  extends Omit<React.ComponentProps<"svg">, "children"> {
  /** Ordered numeric series plotted left-to-right. */
  data: number[];
  /** Semantic stroke and area tint token. */
  tone?: StatCardSparklineTone;
  /** Rendered height in pixels. */
  height?: number;
  /** Render a subtle translucent area fill beneath the sparkline. */
  showArea?: boolean;
  /** Accessible label; when omitted the SVG is marked `aria-hidden`. */
  ariaLabel?: string;
}

function StatCardSparkline({
  data,
  tone = "primary",
  height = 32,
  showArea = true,
  ariaLabel,
  className,
  style,
  ...props
}: StatCardSparklineProps) {
  const safeHeight =
    Number.isFinite(height) && height > 0 ? Math.max(8, height) : 32;
  const paths = buildSparklinePaths(data, SPARKLINE_VIEWBOX_WIDTH, safeHeight);
  const toneClasses = SPARKLINE_TONE_CLASSES[tone];
  const isLabeled = Boolean(ariaLabel);

  return (
    <svg
      data-slot="stat-card-sparkline"
      data-tone={tone}
      data-empty={paths === null ? "true" : undefined}
      viewBox={`0 0 ${SPARKLINE_VIEWBOX_WIDTH} ${safeHeight}`}
      preserveAspectRatio="none"
      role={isLabeled ? "img" : undefined}
      aria-label={isLabeled ? ariaLabel : undefined}
      aria-hidden={isLabeled ? undefined : true}
      focusable="false"
      className={cn("block w-full overflow-visible", className)}
      style={{ height: safeHeight, ...style }}
      {...props}
    >
      {paths && showArea && (
        <path
          data-slot="stat-card-sparkline-area"
          d={paths.areaPath}
          className={cn("stroke-none", toneClasses.fill)}
        />
      )}
      {paths && (
        <path
          data-slot="stat-card-sparkline-line"
          d={paths.linePath}
          fill="none"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          className={toneClasses.stroke}
        />
      )}
    </svg>
  );
}

function StatCardFooter({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="stat-card-footer"
      className={cn(
        "mt-auto flex items-center justify-between gap-2 border-t border-border pt-2.5 text-xs text-muted-foreground group-data-[density=compact]/stat-card:pt-2",
        className,
      )}
      {...props}
    />
  );
}

export {
  StatCard,
  StatCardHeader,
  StatCardLabel,
  StatCardValue,
  StatCardDelta,
  StatCardDescription,
  StatCardSparkline,
  StatCardFooter,
  statCardVariants,
  statCardDeltaVariants,
};
