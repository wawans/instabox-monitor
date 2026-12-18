"use client";

import * as React from "react";
import { Field as BaseField } from "@base-ui/react/field";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const textareaVariants = cva(
  "flex min-h-16 w-full rounded-md bg-secondary text-foreground ring-1 ring-input transition-[color,box-shadow] outline-none placeholder:text-muted-foreground focus-visible:ring-[1.5px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 aria-invalid:ring-destructive aria-invalid:focus-visible:ring-destructive/50",
  {
    variants: {
      size: {
        xs: "min-h-12 px-2 py-1 text-xs",
        sm: "min-h-14 px-2.5 py-1.5 text-xs",
        base: "min-h-16 px-3 py-2 text-sm",
        lg: "min-h-20 px-3.5 py-2.5 text-sm",
      },
    },
    defaultVariants: { size: "base" },
  },
);

export interface TextareaProps
  extends Omit<React.ComponentProps<"textarea">, "className">,
    VariantProps<typeof textareaVariants> {
  className?: string;
  /** Convenience value-change callback alongside native onChange. */
  onValueChange?: (value: string) => void;
  /** Auto-grow with content via CSS field-sizing-content. */
  autoResize?: boolean;
}

/**
 * Multi-line text input. Wrapped with Base UI `Field.Control` so `<Field>`
 * wires `id`, `aria-describedby`, and `aria-invalid` automatically.
 */
const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    { className, size, autoResize = false, onValueChange, onChange, ...props },
    ref,
  ) => (
    <BaseField.Control
      render={
        <textarea
          ref={ref}
          data-slot="textarea"
          data-size={size ?? "base"}
          onChange={(e) => {
            onChange?.(e);
            onValueChange?.(e.target.value);
          }}
          className={cn(
            textareaVariants({ size }),
            autoResize && "field-sizing-content",
            className,
          )}
          {...props}
        />
      }
    />
  ),
);
Textarea.displayName = "Textarea";

/** Shorthand alias for Textarea. */
const InputArea = Textarea;

export { Textarea, InputArea, textareaVariants };
