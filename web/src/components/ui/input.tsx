"use client";

import * as React from "react";
import { Input as BaseInput } from "@base-ui/react/input";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

/**
 * Kumi input treatment: flat — no drop shadow; the edge is a crisp 1px ring
 * in `--input`. Focus thickens it to 1.5px at 50% of `--ring` (`--ring/50`)
 * instead of a solid 2px halo. `aria-invalid` swaps the ring to `--destructive`
 * (1px, 50% at 1.5px on focus).
 */
const inputVariants = cva(
  "flex w-full min-w-0 bg-secondary text-foreground transition-[color,box-shadow] outline-none ring-1 ring-input placeholder:text-muted-foreground focus-visible:ring-[1.5px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 aria-invalid:ring-destructive aria-invalid:focus-visible:ring-destructive/50",
  {
    variants: {
      size: {
        xs: "h-7 px-2 text-xs",
        sm: "h-8 px-2.5 text-xs",
        base: "h-9 px-3 text-sm",
        lg: "h-10 px-3.5 text-sm",
      },
    },
    defaultVariants: { size: "base" },
  },
);

export type InputProps = Omit<
  React.ComponentProps<typeof BaseInput>,
  "className" | "size"
> &
  VariantProps<typeof inputVariants> & { className?: string };

/**
 * Text input built on Base UI's Input, so it composes with `Field` out of the
 * box (label association, validation state) without extra wiring.
 */
const Input = React.forwardRef<
  React.ElementRef<typeof BaseInput>,
  InputProps
>(({ className, size, type, ...props }, ref) => (
  <BaseInput
    ref={ref}
    type={type}
    data-slot="input"
    data-size={size ?? "base"}
    className={cn("rounded-md", inputVariants({ size }), className)}
    {...props}
  />
));
Input.displayName = "Input";

export { Input, inputVariants };
