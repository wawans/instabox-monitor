"use client";

import * as React from "react";
import * as RechartsPrimitive from "recharts";

import { cn } from "@/lib/utils";

const THEMES = { light: "", dark: ".dark" } as const;

export type ChartConfig = {
  [key: string]: {
    label?: React.ReactNode;
    icon?: React.ComponentType<{ className?: string }>;
  } & (
    | { color?: string; theme?: never }
    | { color?: never; theme: Record<keyof typeof THEMES, string> }
  );
};

type ChartContextProps = {
  config: ChartConfig;
};

const ChartContext = React.createContext<ChartContextProps | null>(null);

function useChart() {
  const ctx = React.useContext(ChartContext);
  if (!ctx) {
    throw new Error("useChart must be used within a <ChartContainer />");
  }
  return ctx;
}

/**
 * ChartContainer — shadcn-compatible Recharts wrapper that injects `--color-<key>`
 * CSS variables from `config` and styles gridlines, axes, and cursors with our
 * Kumi semantic tokens.
 */
function ChartContainer({
  id,
  className,
  children,
  config,
  ...props
}: React.ComponentProps<"div"> & {
  config: ChartConfig;
  children: React.ComponentProps<
    typeof RechartsPrimitive.ResponsiveContainer
  >["children"];
}) {
  const uniqueId = React.useId();
  const chartId = `chart-${id || uniqueId.replace(/:/g, "")}`;

  return (
    <ChartContext.Provider value={{ config }}>
      <div
        data-slot="chart"
        data-chart={chartId}
        className={cn(
          "flex aspect-video justify-center text-xs [&_.recharts-cartesian-axis-tick_text]:fill-muted-foreground [&_.recharts-cartesian-grid_line]:stroke-border [&_.recharts-curve.recharts-tooltip-cursor]:stroke-border [&_.recharts-dot[stroke='#fff']]:stroke-transparent [&_.recharts-layer]:outline-none [&_.recharts-polar-grid_[stroke='#ccc']]:stroke-border [&_.recharts-radial-bar-background-sector]:fill-muted [&_.recharts-rectangle.recharts-tooltip-cursor]:fill-muted/60 [&_.recharts-reference-line_[stroke='#ccc']]:stroke-border [&_.recharts-sector]:outline-none [&_.recharts-surface]:outline-none",
          className,
        )}
        {...props}
      >
        <ChartStyle id={chartId} config={config} />
        <RechartsPrimitive.ResponsiveContainer>
          {children}
        </RechartsPrimitive.ResponsiveContainer>
      </div>
    </ChartContext.Provider>
  );
}

function ChartStyle({ id, config }: { id: string; config: ChartConfig }) {
  const colorConfig = Object.entries(config).filter(
    ([, item]) => item.theme || item.color,
  );
  if (colorConfig.length === 0) return null;

  const css = Object.entries(THEMES)
    .map(([theme, prefix]) => {
      const rules = colorConfig
        .map(([key, item]) => {
          const color =
            item.theme?.[theme as keyof typeof item.theme] || item.color;
          return color ? `  --color-${key}: ${color};` : null;
        })
        .filter(Boolean)
        .join("\n");
      return `${prefix} [data-chart="${id}"] {\n${rules}\n}`;
    })
    .join("\n");

  return <style dangerouslySetInnerHTML={{ __html: css }} />;
}

const ChartTooltip = RechartsPrimitive.Tooltip;

export interface ChartTooltipPayloadItem {
  name?: string | number;
  dataKey?: string | number;
  value?: string | number | ReadonlyArray<string | number>;
  color?: string;
  payload?: Record<string, unknown>;
}

export interface ChartTooltipContentProps
  extends React.ComponentProps<"div"> {
  active?: boolean;
  payload?: ReadonlyArray<ChartTooltipPayloadItem>;
  label?: string | number;
  hideLabel?: boolean;
  hideIndicator?: boolean;
  indicator?: "line" | "dot" | "dashed";
  nameKey?: string;
  labelKey?: string;
  labelFormatter?: (
    label: React.ReactNode,
    payload: ReadonlyArray<ChartTooltipPayloadItem>,
  ) => React.ReactNode;
  valueFormatter?: (value: number | string) => React.ReactNode;
}

function ChartTooltipContent({
  active,
  payload,
  label,
  className,
  indicator = "dot",
  hideLabel = false,
  hideIndicator = false,
  labelFormatter,
  valueFormatter,
  nameKey,
  labelKey,
}: ChartTooltipContentProps) {
  const { config } = useChart();

  if (!active || !payload?.length) return null;

  const first = payload[0];
  const labelLookupKey = String(
    labelKey || first?.dataKey || first?.name || "value",
  );
  const labelConfig = getPayloadConfig(config, first, labelLookupKey);
  const resolvedLabel =
    !labelKey && typeof label === "string"
      ? (config[label]?.label ?? label)
      : (labelConfig?.label ?? label);

  return (
    <div
      data-slot="chart-tooltip"
      className={cn(
        "grid min-w-36 items-start gap-1.5 rounded-lg bg-popover px-2.5 py-2 text-xs text-popover-foreground shadow-md ring-1 ring-border",
        className,
      )}
    >
      {!hideLabel && resolvedLabel != null && (
        <div className="font-medium text-foreground">
          {labelFormatter ? labelFormatter(resolvedLabel, payload) : resolvedLabel}
        </div>
      )}
      <div className="grid gap-1">
        {payload.map((item, index) => {
          const key = String(nameKey || item.name || item.dataKey || "value");
          const itemConfig = getPayloadConfig(config, item, key);
          const indicatorColor =
            (item.payload?.fill as string | undefined) || item.color;
          const displayValue =
            typeof item.value === "number" || typeof item.value === "string"
              ? valueFormatter
                ? valueFormatter(item.value)
                : typeof item.value === "number"
                  ? item.value.toLocaleString()
                  : item.value
              : null;

          return (
            <div
              key={`${String(item.dataKey ?? key)}-${index}`}
              className="flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-1.5 text-muted-foreground">
                {!hideIndicator && (
                  <span
                    aria-hidden
                    className={cn(
                      "shrink-0 rounded-[2px]",
                      indicator === "dot" && "size-2 rounded-full",
                      indicator === "line" && "h-2.5 w-1",
                      indicator === "dashed" &&
                        "h-0 w-2.5 border-t-[1.5px] border-dashed",
                    )}
                    style={
                      indicator === "dashed"
                        ? { borderColor: indicatorColor }
                        : { backgroundColor: indicatorColor }
                    }
                  />
                )}
                <span>{itemConfig?.label ?? item.name}</span>
              </div>
              {displayValue != null && (
                <span className="font-mono font-medium text-foreground tabular-nums">
                  {displayValue}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const ChartLegend = RechartsPrimitive.Legend;

export interface ChartLegendPayloadItem {
  value?: string | number;
  dataKey?: string | number;
  color?: string;
}

export interface ChartLegendContentProps extends React.ComponentProps<"div"> {
  payload?: ReadonlyArray<ChartLegendPayloadItem>;
  verticalAlign?: "top" | "bottom" | "middle";
  hideIcon?: boolean;
  nameKey?: string;
}

function ChartLegendContent({
  className,
  hideIcon = false,
  payload,
  verticalAlign = "bottom",
  nameKey,
}: ChartLegendContentProps) {
  const { config } = useChart();
  if (!payload?.length) return null;

  return (
    <div
      data-slot="chart-legend"
      className={cn(
        "flex flex-wrap items-center justify-center gap-4 text-xs text-muted-foreground",
        verticalAlign === "top" ? "pb-3" : "pt-3",
        className,
      )}
    >
      {payload.map((item, idx) => {
        const key = String(nameKey || item.dataKey || item.value || "value");
        const itemConfig = config[key];
        const Icon = itemConfig?.icon;

        return (
          <div key={`${key}-${idx}`} className="flex items-center gap-1.5">
            {Icon && !hideIcon ? (
              <Icon className="size-3.5 text-muted-foreground" />
            ) : (
              !hideIcon && (
                <span
                  aria-hidden
                  className="size-2 shrink-0 rounded-[2px]"
                  style={{ backgroundColor: item.color }}
                />
              )
            )}
            <span>{itemConfig?.label ?? item.value}</span>
          </div>
        );
      })}
    </div>
  );
}

function getPayloadConfig(
  config: ChartConfig,
  payload: ChartTooltipPayloadItem | undefined,
  key: string,
) {
  if (!payload) return undefined;
  const inner = payload.payload;
  let configKey = key;
  if (inner && typeof inner[key] === "string") {
    configKey = inner[key] as string;
  }
  return config[configKey] ?? config[key];
}

export {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartLegend,
  ChartLegendContent,
  ChartStyle,
};
