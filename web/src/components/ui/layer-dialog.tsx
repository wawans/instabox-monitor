"use client";

import * as React from "react";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { AlertDialog as BaseAlertDialog } from "@base-ui/react/alert-dialog";
import { XIcon } from "@phosphor-icons/react";
import { cva, type VariantProps } from "class-variance-authority";

import { Button, type ButtonProps } from "@/components/ui/button";
import {
  ScrollAreaContent,
  ScrollAreaRoot,
  ScrollAreaScrollbar,
  ScrollAreaViewport,
} from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

/**
 * LayerDialog — strict dialog composition on Base UI Dialog /
 * AlertDialog:
 *
 *   <LayerDialog.Root>
 *     <LayerDialog.Trigger render={<Button>…</Button>} />
 *     <LayerDialog.Content>
 *       <LayerDialog.Title>…</LayerDialog.Title>
 *       <LayerDialog.Description>…</LayerDialog.Description>
 *       <LayerDialog.Body>…fields…</LayerDialog.Body>
 *       <LayerDialog.Actions>
 *         <LayerDialog.Action>Save</LayerDialog.Action>
 *       </LayerDialog.Actions>
 *     </LayerDialog.Content>
 *   </LayerDialog.Root>
 *
 * Composition rules (enforced by structure):
 * - Title + Description live in a sticky header frame; the description folds
 *   away once the body scrolls, and the frame gains a hairline divider.
 * - Only the Body scrolls; header and footer stay pinned. Height is capped
 *   by the viewport (85vh).
 * - Without Actions the header sole X dismisses. With Actions the X is
 *   replaced by an automatic dismiss button (Close; Cancel in Alert mode)
 *   plus exactly one primary Action.
 * - LayerDialog.Alert uses Base UI AlertDialog (role=alertdialog, always
 *   modal, Cancel by default) for destructive/critical confirmations.
 *
 * Responsive layout: stays a centered Dialog at all viewport sizes with
 * near-full-width padding on mobile (no swipe bottom-sheet).
 */

type ModeContextValue = { alert: boolean; dismissDisabled: boolean };
const ModeContext = React.createContext<ModeContextValue>({
  alert: false,
  dismissDisabled: false,
});

type ContentContextValue = {
  hasActions: boolean;
  setHasActions: (value: boolean) => void;
  scrolled: boolean;
  setScrolled: (value: boolean) => void;
  alert: boolean;
};
const ContentContext = React.createContext<ContentContextValue | null>(null);

function useContentContext() {
  const ctx = React.useContext(ContentContext);
  if (!ctx)
    throw new Error(
      "LayerDialog parts must be used inside <LayerDialog.Content>",
    );
  return ctx;
}

/* Root -------------------------------------------------------------------- */

function LayerDialogRoot({
  dismissDisabled = false,
  onOpenChange,
  ...props
}: React.ComponentProps<typeof BaseDialog.Root> & {
  /** Prevent dismissing the dialog via Escape, backdrop, or close controls. */
  dismissDisabled?: boolean;
}) {
  return (
    <ModeContext.Provider value={{ alert: false, dismissDisabled }}>
      <BaseDialog.Root
        onOpenChange={(open, details) => {
          if (!open && dismissDisabled) return;
          onOpenChange?.(open, details);
        }}
        {...props}
      />
    </ModeContext.Provider>
  );
}

function LayerDialogAlert({
  dismissDisabled = false,
  onOpenChange,
  ...props
}: React.ComponentProps<typeof BaseAlertDialog.Root> & {
  /** Prevent dismissing the alert dialog (e.g. during async deletion). */
  dismissDisabled?: boolean;
}) {
  return (
    <ModeContext.Provider value={{ alert: true, dismissDisabled }}>
      {/* AlertDialog is always modal and blocks backdrop dismissal itself. */}
      <BaseAlertDialog.Root
        onOpenChange={(open, details) => {
          if (!open && dismissDisabled) return;
          onOpenChange?.(open, details);
        }}
        {...props}
      />
    </ModeContext.Provider>
  );
}

/* Trigger ----------------------------------------------------------------- */

function LayerDialogTrigger(
  props: React.ComponentProps<typeof BaseDialog.Trigger>,
) {
  const { alert } = React.useContext(ModeContext);
  return alert ? (
    <BaseAlertDialog.Trigger
      {...(props as React.ComponentProps<typeof BaseAlertDialog.Trigger>)}
    />
  ) : (
    <BaseDialog.Trigger {...props} />
  );
}

/* Title / Description (header frame) -------------------------------------- */

const LayerDialogTitle = React.forwardRef<
  React.ElementRef<typeof BaseDialog.Title>,
  React.ComponentProps<typeof BaseDialog.Title>
>(({ className, ...props }, ref) => (
  <BaseDialog.Title
    ref={ref}
    data-slot="layer-dialog-title"
    className={cn("text-base leading-snug font-semibold", className)}
    {...props}
  />
));
LayerDialogTitle.displayName = "LayerDialogTitle";

const LayerDialogDescription = React.forwardRef<
  React.ElementRef<typeof BaseDialog.Description>,
  React.ComponentProps<typeof BaseDialog.Description>
>(({ className, ...props }, ref) => {
  const { scrolled } = useContentContext();
  return (
    <div
      data-slot="layer-dialog-description-wrap"
      className={cn(
        "overflow-hidden transition-[max-height,opacity] duration-200",
        scrolled ? "max-h-0 opacity-0" : "max-h-24 opacity-100",
      )}
    >
      <BaseDialog.Description
        ref={ref}
        data-slot="layer-dialog-description"
        className={cn(
          "text-sm leading-relaxed text-muted-foreground",
          className,
        )}
        {...props}
      />
    </div>
  );
});
LayerDialogDescription.displayName = "LayerDialogDescription";

/* Body (scrollable) -------------------------------------------------------- */

const LayerDialogBody = React.forwardRef<
  HTMLDivElement,
  React.ComponentProps<"div">
>(({ className, onScroll, children, ...props }, ref) => {
  const { setScrolled } = useContentContext();
  return (
    <ScrollAreaRoot
      data-slot="layer-dialog-body"
      className="flex min-h-0 flex-1 flex-col"
    >
      <ScrollAreaViewport
        ref={ref}
        onScroll={(e) => {
          setScrolled(e.currentTarget.scrollTop > 0);
          onScroll?.(e);
        }}
        className="min-h-0 flex-1 outline-none"
        {...props}
      >
        <ScrollAreaContent
          className={cn(
            "px-4 pt-0.5 pb-4 sm:px-[18px] sm:pb-[18px]",
            className,
          )}
        >
          {children}
        </ScrollAreaContent>
      </ScrollAreaViewport>
      <ScrollAreaScrollbar orientation="vertical" />
    </ScrollAreaRoot>
  );
});
LayerDialogBody.displayName = "LayerDialogBody";

/** Full-bleed divider inside Body (extends through the body padding). */
function LayerDialogSeparator({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="layer-dialog-separator"
      role="separator"
      className={cn("-mx-4 my-4 h-px bg-border sm:-mx-[18px]", className)}
      {...props}
    />
  );
}

/* Actions / Action (footer) ------------------------------------------------ */

function LayerDialogActions({
  className,
  children,
  dismissLabel,
  ...props
}: React.ComponentProps<"div"> & { dismissLabel?: string }) {
  const { setHasActions, alert } = useContentContext();
  const { dismissDisabled } = React.useContext(ModeContext);

  React.useLayoutEffect(() => {
    setHasActions(true);
    return () => setHasActions(false);
  }, [setHasActions]);

  return (
    <div
      data-slot="layer-dialog-actions"
      className={cn(
        "flex shrink-0 flex-col-reverse gap-2 px-0.5 pt-2.5 pb-0.5 sm:flex-row sm:items-center sm:justify-end",
        className,
      )}
      {...props}
    >
      <BaseDialog.Close
        disabled={dismissDisabled}
        render={
          <Button
            variant="ghost"
            disabled={dismissDisabled}
            className="max-sm:bg-secondary max-sm:ring-1 max-sm:ring-input"
          >
            {dismissLabel ?? (alert ? "Cancel" : "Close")}
          </Button>
        }
      />
      {children}
    </div>
  );
}

export interface LayerDialogActionProps
  extends Omit<ButtonProps, "variant" | "size" | "shape" | "icon"> {
  variant?: "primary" | "destructive";
}

/** The single primary action in the footer. */
const LayerDialogAction = React.forwardRef<
  React.ElementRef<typeof Button>,
  LayerDialogActionProps
>(({ variant = "primary", ...props }, ref) => (
  <Button ref={ref} variant={variant} {...props} />
));
LayerDialogAction.displayName = "LayerDialogAction";

/* Content ------------------------------------------------------------------ */

const layerDialogContentVariants = cva(
  // Shell padding p-1.5 (6px): the white surface sits 6px inside the elevated
  // popup shell on all sides.
  "fixed left-1/2 z-50 flex max-h-[85vh] w-full -translate-x-1/2 flex-col overflow-hidden rounded-lg bg-popover p-1.5 text-popover-foreground shadow-lg ring-1 ring-border transition-[opacity,transform] duration-150 outline-none data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.98] data-[starting-style]:opacity-0",
  {
    variants: {
      size: {
        sm: "max-w-[calc(100%-2rem)] sm:max-w-[448px]",
        base: "max-w-[calc(100%-2rem)] sm:max-w-[576px]",
        lg: "max-w-[calc(100%-2rem)] sm:max-w-[672px]",
        xl: "max-w-[calc(100%-2rem)] sm:max-w-[768px]",
      },
      verticalAlign: {
        center: "top-1/2 -translate-y-1/2",
        top: "top-[10vh]",
      },
    },
    defaultVariants: { size: "base", verticalAlign: "center" },
  },
);

export interface LayerDialogContentProps
  extends Omit<React.ComponentProps<typeof BaseDialog.Popup>, "className">,
    VariantProps<typeof layerDialogContentVariants> {
  className?: string;
  /** Accessible label for the automatic X button (shown without Actions). */
  closeLabel?: string;
  showCloseButton?: boolean;
}

function LayerDialogContent({
  className,
  size,
  verticalAlign,
  closeLabel = "Close",
  showCloseButton = true,
  children,
  ...props
}: LayerDialogContentProps) {
  const { alert, dismissDisabled } = React.useContext(ModeContext);
  const [hasActions, setHasActions] = React.useState(false);
  const [scrolled, setScrolled] = React.useState(false);

  // Strict composition: Title/Description → header frame, Body (and any
  // unrecognized children) → scrollable body, Actions → footer.
  const header: React.ReactNode[] = [];
  const body: React.ReactNode[] = [];
  const footer: React.ReactNode[] = [];
  React.Children.forEach(children, (child) => {
    if (
      React.isValidElement(child) &&
      (child.type === LayerDialogTitle ||
        child.type === LayerDialogDescription)
    ) {
      header.push(child);
    } else if (
      React.isValidElement(child) &&
      child.type === LayerDialogActions
    ) {
      footer.push(child);
    } else {
      body.push(child);
    }
  });

  const ctx: ContentContextValue = {
    hasActions,
    setHasActions,
    scrolled,
    setScrolled,
    alert,
  };

  return (
    <ContentContext.Provider value={ctx}>
      <BaseDialog.Portal>
        <BaseDialog.Backdrop
          data-slot="layer-dialog-overlay"
          className="fixed inset-0 z-50 bg-foreground/40 transition-opacity duration-150 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0"
        />
        <BaseDialog.Popup
          data-slot="layer-dialog-content"
          data-size={size ?? "base"}
          className={cn(
            layerDialogContentVariants({ size, verticalAlign }),
            className,
          )}
          {...props}
        >
          {/* White surface inset 6px (shell p-1.5) in the elevated popup.
              The Actions footer sits below/outside the surface on the shell,
              separated by the card edge. */}
          <div
            data-slot="layer-dialog-surface"
            className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg bg-card ring-1 ring-border"
          >
            <div
              data-slot="layer-dialog-header"
              data-scrolled={scrolled || undefined}
              className={cn(
                "relative shrink-0 px-4 py-4 transition-shadow sm:px-[18px]",
                scrolled && "border-b border-border",
              )}
            >
              <div className="grid gap-1.5 pr-8">{header}</div>
              {showCloseButton && !hasActions && !alert && (
                <BaseDialog.Close
                  data-slot="layer-dialog-close"
                  disabled={dismissDisabled}
                  aria-label={closeLabel}
                  title={closeLabel}
                  className="absolute top-4 right-3 inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4"
                >
                  <XIcon aria-hidden />
                </BaseDialog.Close>
              )}
            </div>
            {body}
          </div>
          {footer}
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </ContentContext.Provider>
  );
}

/* Compound ----------------------------------------------------------------- */

const LayerDialog = Object.assign(LayerDialogRoot, {
  Root: LayerDialogRoot,
  Alert: LayerDialogAlert,
  Trigger: LayerDialogTrigger,
  Content: LayerDialogContent,
  Title: LayerDialogTitle,
  Description: LayerDialogDescription,
  Body: LayerDialogBody,
  Separator: LayerDialogSeparator,
  Actions: LayerDialogActions,
  Action: LayerDialogAction,
});

export {
  LayerDialog,
  LayerDialogRoot,
  LayerDialogAlert,
  LayerDialogTrigger,
  LayerDialogContent,
  LayerDialogTitle,
  LayerDialogDescription,
  LayerDialogBody,
  LayerDialogSeparator,
  LayerDialogActions,
  LayerDialogAction,
  layerDialogContentVariants,
};
