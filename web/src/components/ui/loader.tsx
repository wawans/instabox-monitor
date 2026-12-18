import * as React from "react";
import { CircleNotchIcon } from "@phosphor-icons/react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const loaderVariants = cva("inline-flex shrink-0 animate-spin", {
  variants: {
    size: {
      sm: "size-3.5",
      base: "size-4",
      lg: "size-6",
    },
  },
  defaultVariants: { size: "base" },
});

export interface LoaderProps
  extends Omit<React.ComponentProps<"span">, "className"> {
  className?: string;
  /** Preset token (`"sm" | "base" | "lg"`) or custom pixel size (e.g. `24`). */
  size?: VariantProps<typeof loaderVariants>["size"] | number;
  label?: string;
}

/** Standalone loading spinner (custom composition; Button loading uses the same pattern). */
function Loader({
  className,
  size = "base",
  label = "Loading",
  style,
  ...props
}: LoaderProps) {
  const isNumeric = typeof size === "number";

  return (
    <span
      role="status"
      aria-label={label}
      data-slot="loader"
      data-size={String(size)}
      style={isNumeric ? { width: size, height: size, ...style } : style}
      className={cn(
        loaderVariants({ size: isNumeric ? undefined : size }),
        isNumeric && "size-auto",
        className,
      )}
      {...props}
    >
      <CircleNotchIcon aria-hidden className="size-full" />
    </span>
  );
}

export { Loader, loaderVariants };
