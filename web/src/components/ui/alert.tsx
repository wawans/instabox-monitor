import * as React from "react";
import {
  CheckCircleIcon,
  InfoIcon,
  WarningIcon,
  XCircleIcon,
} from "@phosphor-icons/react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

/**
 * Inline status alert message. Solid variants use semantic tint fills with
 * matching tint-foreground text; the icon is auto-selected per variant unless
 * an explicit `icon` is passed. Pass `icon={null}` to suppress it.
 */
const alertVariants = cva(
  "relative flex w-full items-start gap-2.5 rounded-md px-3.5 py-3 text-sm ring-1 ring-transparent [&>svg]:mt-0.5 [&>svg]:size-4 [&>svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-muted text-foreground ring-border [&>svg]:text-muted-foreground",
        info: "bg-info-tint text-info-tint-foreground [&>svg]:text-info-tint-foreground",
        success:
          "bg-success-tint text-success-tint-foreground [&>svg]:text-success-tint-foreground",
        warning:
          "bg-warning-tint text-warning-tint-foreground [&>svg]:text-warning-tint-foreground",
        destructive:
          "bg-destructive-tint text-destructive-tint-foreground [&>svg]:text-destructive-tint-foreground",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

const variantIcons = {
  default: InfoIcon,
  info: InfoIcon,
  success: CheckCircleIcon,
  warning: WarningIcon,
  destructive: XCircleIcon,
} as const;

export interface AlertProps
  extends Omit<React.ComponentProps<"div">, "title">,
    VariantProps<typeof alertVariants> {
  /** Icon element; defaults per variant. Pass `null` to render no icon. */
  icon?: React.ReactNode;
  title?: React.ReactNode;
}

function Alert({
  className,
  variant,
  icon,
  title,
  children,
  ...props
}: AlertProps) {
  const resolvedVariant = variant ?? "default";
  const Icon = variantIcons[resolvedVariant];
  const iconNode =
    icon === null ? null : icon !== undefined ? icon : <Icon weight="fill" aria-hidden />;

  const resolvedRole =
    props.role ??
    (resolvedVariant === "warning" || resolvedVariant === "destructive"
      ? "alert"
      : "status");

  return (
    <div
      role={resolvedRole}
      data-slot="alert"
      data-variant={resolvedVariant}
      className={cn(alertVariants({ variant }), className)}
      {...props}
    >
      {iconNode}
      <div className="grid flex-1 gap-0.5">
        {title != null && (
          <div data-slot="alert-title" className="font-medium">
            {title}
          </div>
        )}
        {children != null && (
          <div data-slot="alert-description" className="text-sm opacity-90">
            {children}
          </div>
        )}
      </div>
    </div>
  );
}

export { Alert, alertVariants };
