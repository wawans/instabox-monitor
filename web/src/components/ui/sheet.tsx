"use client";

import * as React from "react";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { XIcon } from "@phosphor-icons/react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

/**
 * Slide-over drawer / sheet panel built on Base UI Dialog.
 *
 * Layering: content renders in a portal. Ensure the app root creates its own
 * stacking context — `#root { isolation: isolate; }` (shipped with the theme
 * item) — instead of escalating z-indexes on popups. See DESIGN.md §5.
 */
const Sheet = BaseDialog.Root;
const SheetPortal = BaseDialog.Portal;

function SheetTrigger(props: React.ComponentProps<typeof BaseDialog.Trigger>) {
  return <BaseDialog.Trigger data-slot="sheet-trigger" {...props} />;
}

function SheetClose(props: React.ComponentProps<typeof BaseDialog.Close>) {
  return <BaseDialog.Close data-slot="sheet-close" {...props} />;
}

function SheetOverlay({
  className,
  ...props
}: Omit<React.ComponentProps<typeof BaseDialog.Backdrop>, "className"> & {
  className?: string;
}) {
  return (
    <BaseDialog.Backdrop
      data-slot="sheet-overlay"
      className={cn(
        "fixed inset-0 z-50 bg-foreground/30 transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0",
        className,
      )}
      {...props}
    />
  );
}

const sheetContentVariants = cva(
  "fixed z-50 flex flex-col overflow-hidden bg-card text-foreground shadow-lg ring-1 ring-border transition-[transform,opacity] duration-200 ease-out outline-none data-[ending-style]:opacity-0 data-[starting-style]:opacity-0",
  {
    variants: {
      side: {
        right:
          "inset-y-0 right-0 w-full border-l border-border data-[starting-style]:translate-x-full data-[ending-style]:translate-x-full",
        left:
          "inset-y-0 left-0 w-full border-r border-border data-[starting-style]:-translate-x-full data-[ending-style]:-translate-x-full",
        top:
          "inset-x-0 top-0 w-full border-b border-border data-[starting-style]:-translate-y-full data-[ending-style]:-translate-y-full",
        bottom:
          "inset-x-0 bottom-0 w-full border-t border-border data-[starting-style]:translate-y-full data-[ending-style]:translate-y-full",
      },
      size: {
        sm: "",
        base: "",
        lg: "",
        xl: "",
        full: "",
      },
    },
    compoundVariants: [
      { side: ["left", "right"], size: "sm", class: "max-w-sm" },
      { side: ["left", "right"], size: "base", class: "max-w-md" },
      { side: ["left", "right"], size: "lg", class: "max-w-lg" },
      { side: ["left", "right"], size: "xl", class: "max-w-2xl" },
      { side: ["left", "right"], size: "full", class: "max-w-none w-screen" },
      { side: ["top", "bottom"], size: "sm", class: "max-h-[35vh]" },
      { side: ["top", "bottom"], size: "base", class: "max-h-[50vh]" },
      { side: ["top", "bottom"], size: "lg", class: "max-h-[70vh]" },
      { side: ["top", "bottom"], size: "xl", class: "max-h-[85vh]" },
      { side: ["top", "bottom"], size: "full", class: "h-screen max-h-none" },
    ],
    defaultVariants: {
      side: "right",
      size: "base",
    },
  },
);

export interface SheetContentProps
  extends Omit<React.ComponentProps<typeof BaseDialog.Popup>, "className">,
    VariantProps<typeof sheetContentVariants> {
  className?: string;
  /** Shows the top-right dismiss icon button inside the sheet. */
  showCloseButton?: boolean;
  /** Accessible label for the automatic close icon button. */
  closeLabel?: string;
}

function SheetContent({
  className,
  side = "right",
  size = "base",
  showCloseButton = true,
  closeLabel = "Close",
  children,
  ...props
}: SheetContentProps) {
  const resolvedSide = side ?? "right";
  const resolvedSize = size ?? "base";

  return (
    <SheetPortal>
      <SheetOverlay />
      <BaseDialog.Popup
        data-slot="sheet-content"
        data-side={resolvedSide}
        data-size={resolvedSize}
        className={cn(
          sheetContentVariants({ side: resolvedSide, size: resolvedSize }),
          className,
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <BaseDialog.Close
            data-slot="sheet-close"
            aria-label={closeLabel}
            className="absolute top-3.5 right-3.5 z-20 inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4"
          >
            <XIcon aria-hidden />
          </BaseDialog.Close>
        )}
      </BaseDialog.Popup>
    </SheetPortal>
  );
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-header"
      className={cn(
        "sticky top-0 z-10 flex shrink-0 flex-col gap-1 border-b border-border bg-card px-5 py-4 pr-12",
        className,
      )}
      {...props}
    />
  );
}

function SheetTitle({
  className,
  ...props
}: Omit<React.ComponentProps<typeof BaseDialog.Title>, "className"> & {
  className?: string;
}) {
  return (
    <BaseDialog.Title
      data-slot="sheet-title"
      className={cn(
        "text-base leading-snug font-semibold text-foreground",
        className,
      )}
      {...props}
    />
  );
}

function SheetDescription({
  className,
  ...props
}: Omit<React.ComponentProps<typeof BaseDialog.Description>, "className"> & {
  className?: string;
}) {
  return (
    <BaseDialog.Description
      data-slot="sheet-description"
      className={cn(
        "text-sm leading-relaxed text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

function SheetBody({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-body"
      className={cn("min-h-0 flex-1 overflow-y-auto px-5 py-4", className)}
      {...props}
    />
  );
}

function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn(
        "sticky bottom-0 z-10 flex shrink-0 flex-col-reverse gap-2 border-t border-border bg-elevated px-5 py-3.5 sm:flex-row sm:items-center sm:justify-end",
        className,
      )}
      {...props}
    />
  );
}

export {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetOverlay,
  SheetPortal,
  SheetTitle,
  SheetTrigger,
  sheetContentVariants,
};
