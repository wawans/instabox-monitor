"use client";

import * as React from "react";
import { CheckIcon, CopyIcon } from "@phosphor-icons/react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Inline copyable text (custom composition): mono text + ghost icon button
 * that copies to the clipboard and briefly shows a check. Falls back to
 * `document.execCommand` when the Clipboard API is unavailable.
 */
function InlineCopyText({
  text,
  className,
  copyLabel = "Copy to clipboard",
  copiedLabel = "Copied",
  ...props
}: Omit<React.ComponentProps<"span">, "children"> & {
  text: string;
  copyLabel?: string;
  copiedLabel?: string;
}) {
  const [copied, setCopied] = React.useState(false);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const copy = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error("Clipboard API unavailable");
      }
    } catch {
      if (typeof document === "undefined") return;
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2000);
  };

  return (
    <span
      data-slot="inline-copy-text"
      className={cn("inline-flex items-center gap-1", className)}
      {...props}
    >
      <code className="text-sm">{text}</code>
      <Button
        type="button"
        variant="ghost"
        size="xs"
        shape="square"
        className="size-6 text-muted-foreground hover:text-foreground"
        aria-label={copied ? copiedLabel : copyLabel}
        title={copied ? copiedLabel : copyLabel}
        onClick={copy}
      >
        {copied ? (
          <CheckIcon aria-hidden className="text-success-tint-foreground" />
        ) : (
          <CopyIcon aria-hidden />
        )}
      </Button>
      <span aria-live="polite" className="sr-only">
        {copied ? copiedLabel : ""}
      </span>
    </span>
  );
}

export { InlineCopyText };
