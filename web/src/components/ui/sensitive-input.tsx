"use client";

import * as React from "react";
import { EyeIcon, EyeSlashIcon } from "@phosphor-icons/react";

import { Button } from "@/components/ui/button";
import { Input, type InputProps } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Password-style input with a show/hide toggle (custom composition of Input
 * + icon Button). Composes with Field like Input; the toggle carries an
 * aria-label and `aria-pressed`. Type is forced to password/text by state —
 * any `type` prop is ignored.
 */
const SensitiveInput = React.forwardRef<
  React.ElementRef<typeof Input>,
  Omit<InputProps, "type"> & { toggleLabel?: string }
>(
  (
    {
      className,
      size,
      disabled,
      toggleLabel = "Toggle password visibility",
      ...props
    },
    ref,
  ) => {
    const [visible, setVisible] = React.useState(false);

    return (
      <div className="relative" data-slot="sensitive-input">
        <Input
          ref={ref}
          size={size}
          disabled={disabled}
          type={visible ? "text" : "password"}
          className={cn(size === "xs" ? "pr-7" : "pr-9", className)}
          {...props}
        />
        <Button
          type="button"
          variant="ghost"
          size={size === "xs" ? "xs" : "sm"}
          shape="square"
          disabled={disabled}
          className={cn(
            "absolute top-1/2 right-1 -translate-y-1/2 text-muted-foreground hover:text-foreground",
            size === "xs" ? "size-5" : size === "sm" ? "size-6" : "size-7",
          )}
          aria-label={toggleLabel}
          aria-pressed={visible}
          title={toggleLabel}
          onClick={() => setVisible((v) => !v)}
        >
          {visible ? (
            <EyeSlashIcon aria-hidden />
          ) : (
            <EyeIcon aria-hidden />
          )}
        </Button>
      </div>
    );
  },
);
SensitiveInput.displayName = "SensitiveInput";

export { SensitiveInput };
