"use client";

import * as React from "react";
import { Toast as BaseToast } from "@base-ui/react/toast";
import {
  CheckCircleIcon,
  InfoIcon,
  WarningCircleIcon,
  WarningIcon,
  XIcon,
} from "@phosphor-icons/react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const toastVariants = cva(
  "group relative w-full overflow-hidden rounded-lg bg-card text-sm shadow-lg ring-1 transition-[opacity,transform] duration-150 outline-none select-none data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:translate-y-2 data-[starting-style]:opacity-0",
  {
    variants: {
      variant: {
        default: "ring-border",
        info: "ring-info/40",
        success: "ring-success/40",
        warning: "ring-warning/50",
        destructive: "ring-destructive/45",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

const toastSurfaceVariants = cva("flex w-full items-start gap-3 p-3.5", {
  variants: {
    variant: {
      default: "bg-card text-card-foreground",
      info: "bg-info-tint text-info-tint-foreground",
      success: "bg-success-tint text-success-tint-foreground",
      warning: "bg-warning-tint text-warning-tint-foreground",
      destructive: "bg-destructive-tint text-destructive-tint-foreground",
    },
  },
  defaultVariants: {
    variant: "default",
  },
});

type ToastVariant = NonNullable<VariantProps<typeof toastVariants>["variant"]>;

const TOAST_ICONS: Partial<Record<ToastVariant, React.ReactNode>> = {
  info: (
    <InfoIcon
      className="mt-0.5 size-4 shrink-0 text-info-tint-foreground"
      aria-hidden
    />
  ),
  success: (
    <CheckCircleIcon
      className="mt-0.5 size-4 shrink-0 text-success-tint-foreground"
      aria-hidden
    />
  ),
  warning: (
    <WarningIcon
      className="mt-0.5 size-4 shrink-0 text-warning-tint-foreground"
      aria-hidden
    />
  ),
  destructive: (
    <WarningCircleIcon
      className="mt-0.5 size-4 shrink-0 text-destructive-tint-foreground"
      aria-hidden
    />
  ),
};

function resolveVariant(type?: string): ToastVariant {
  if (type === "error") return "destructive";
  if (
    type === "info" ||
    type === "success" ||
    type === "warning" ||
    type === "destructive"
  ) {
    return type;
  }
  return "default";
}

const useToastManager = BaseToast.useToastManager;
const createToastManager = BaseToast.createToastManager;

/**
 * ToastProvider wraps your app and renders the default bottom-right ToastViewport
 * + ToastList automatically. Call `useToastManager().add({ title, description, type })`
 * from anywhere inside.
 */
function ToastProvider({
  children,
  viewportClassName,
  ...props
}: React.ComponentProps<typeof BaseToast.Provider> & {
  viewportClassName?: string;
}) {
  return (
    <BaseToast.Provider {...props}>
      {children}
      <ToastViewport className={viewportClassName} />
    </BaseToast.Provider>
  );
}

function ToastViewport({
  className,
  ...props
}: Omit<React.ComponentProps<typeof BaseToast.Viewport>, "className"> & {
  className?: string;
}) {
  const { toasts } = BaseToast.useToastManager();

  return (
    <BaseToast.Portal>
      <BaseToast.Viewport
        data-slot="toast-viewport"
        className={cn(
          "fixed right-4 bottom-4 z-50 flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2 outline-none",
          className,
        )}
        {...props}
      >
        {toasts.map((toast) => {
          const variant = resolveVariant(toast.type);
          const icon = TOAST_ICONS[variant];
          return (
            <BaseToast.Root
              key={toast.id}
              toast={toast}
              data-slot="toast"
              data-variant={variant}
              className={toastVariants({ variant })}
            >
              <div className={toastSurfaceVariants({ variant })}>
                {icon}
                <BaseToast.Content
                  data-slot="toast-content"
                  className="grid min-w-0 flex-1 gap-0.5"
                >
                  {toast.title && (
                    <BaseToast.Title
                      data-slot="toast-title"
                      className="font-medium leading-snug"
                    />
                  )}
                  {toast.description && (
                    <BaseToast.Description
                      data-slot="toast-description"
                      className={cn(
                        "text-xs leading-relaxed",
                        variant === "default"
                          ? "text-muted-foreground"
                          : "opacity-90",
                      )}
                    />
                  )}
                  {toast.actionProps && (
                    <div className="pt-1.5">
                      <BaseToast.Action
                        data-slot="toast-action"
                        className="inline-flex h-6 cursor-pointer items-center rounded-sm bg-secondary px-2 text-xs font-medium text-secondary-foreground ring-1 ring-input transition-colors outline-none hover:bg-accent focus-visible:ring-[1.5px] focus-visible:ring-ring/50"
                      />
                    </div>
                  )}
                </BaseToast.Content>
                <BaseToast.Close
                  data-slot="toast-close"
                  aria-label="Dismiss notification"
                  className="-mt-0.5 -mr-1 inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-current/70 transition-colors outline-none hover:bg-foreground/10 hover:text-current focus-visible:ring-[1.5px] focus-visible:ring-ring/50 [&_svg]:size-3.5"
                >
                  <XIcon aria-hidden />
                </BaseToast.Close>
              </div>
            </BaseToast.Root>
          );
        })}
      </BaseToast.Viewport>
    </BaseToast.Portal>
  );
}

export {
  ToastProvider,
  ToastViewport,
  useToastManager,
  createToastManager,
  toastVariants,
};
