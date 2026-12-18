"use client";

import * as React from "react";
import {
  CheckIcon,
  CopyIcon,
  EyeIcon,
  EyeSlashIcon,
} from "@phosphor-icons/react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface ClipboardTextProps
  extends Omit<React.ComponentProps<"div">, "children"> {
  /** Text displayed in the block (also copied unless `textToCopy` is provided). */
  text: string;
  /** Optional alternate string copied to the clipboard instead of `text`. */
  textToCopy?: string;
  /** Mask the displayed text behind bullets with a reveal/hide toggle. */
  masked?: boolean;
  /** Optional header label shown above the block. */
  title?: string;
  copyLabel?: string;
  copiedLabel?: string;
}

/**
 * Block copy surface (custom composition, block sibling of InlineCopyText):
 * monospace content on a tinted surface with hairline ring, optional masking
 * reveal toggle, and a copy button with check feedback + polite live region.
 */
function ClipboardText({
  text,
  textToCopy,
  masked = false,
  title,
  copyLabel = "Copy to clipboard",
  copiedLabel = "Copied",
  className,
  ...props
}: ClipboardTextProps) {
  const [copied, setCopied] = React.useState(false);
  const [revealed, setRevealed] = React.useState(false);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const payload = textToCopy ?? text;
  const displayed =
    masked && !revealed
      ? "•".repeat(Math.min(Math.max(text.length, 8), 32))
      : text;
  const isMultiline = displayed.includes("\n");

  const copy = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(payload);
      } else {
        throw new Error("Clipboard API unavailable");
      }
    } catch {
      if (typeof document === "undefined") return;
      const ta = document.createElement("textarea");
      ta.value = payload;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      data-slot="clipboard-text"
      data-copied={copied || undefined}
      className={cn(
        "min-w-0 overflow-hidden rounded-lg bg-muted text-foreground ring-1 ring-border",
        className,
      )}
      {...props}
    >
      {title && (
        <div
          data-slot="clipboard-text-header"
          className="flex items-center justify-between border-b border-border bg-elevated px-3 py-1.5 text-xs font-medium text-muted-foreground"
        >
          <span>{title}</span>
          <div className="flex items-center gap-1">
            {masked && (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                shape="square"
                onClick={() => setRevealed((r) => !r)}
                aria-label={revealed ? "Hide value" : "Reveal value"}
                aria-pressed={revealed}
              >
                {revealed ? (
                  <EyeSlashIcon aria-hidden />
                ) : (
                  <EyeIcon aria-hidden />
                )}
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={copy}
              aria-label={copied ? copiedLabel : copyLabel}
              className="gap-1 text-xs"
            >
              {copied ? (
                <>
                  <CheckIcon
                    className="text-success-tint-foreground"
                    aria-hidden
                  />
                  {copiedLabel}
                </>
              ) : (
                <>
                  <CopyIcon aria-hidden />
                  Copy
                </>
              )}
            </Button>
          </div>
        </div>
      )}
      <div
        className={cn(
          "relative flex min-w-0 justify-between gap-2 px-3 py-2.5",
          isMultiline ? "items-start" : "items-center",
        )}
      >
        <pre
          className={cn(
            "min-w-0 flex-1 overflow-x-auto scrollbar-hide font-mono text-xs leading-relaxed",
            isMultiline ? "whitespace-pre" : "whitespace-nowrap",
          )}
        >
          <code>{displayed}</code>
        </pre>
        {!title && (
          <div className="flex shrink-0 items-center gap-1">
            {masked && (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                shape="square"
                onClick={() => setRevealed((r) => !r)}
                aria-label={revealed ? "Hide value" : "Reveal value"}
                aria-pressed={revealed}
              >
                {revealed ? (
                  <EyeSlashIcon aria-hidden />
                ) : (
                  <EyeIcon aria-hidden />
                )}
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="xs"
              shape="square"
              onClick={copy}
              aria-label={copied ? copiedLabel : copyLabel}
              title={copied ? copiedLabel : copyLabel}
            >
              {copied ? (
                <CheckIcon
                  className="text-success-tint-foreground"
                  aria-hidden
                />
              ) : (
                <CopyIcon aria-hidden />
              )}
            </Button>
          </div>
        )}
      </div>
      <span className="sr-only" aria-live="polite">
        {copied ? copiedLabel : ""}
      </span>
    </div>
  );
}

export { ClipboardText };
