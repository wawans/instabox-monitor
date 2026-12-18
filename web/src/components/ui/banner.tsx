"use client";

import * as React from "react";
import {
  CheckCircleIcon,
  InfoIcon,
  WarningCircleIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import { cva, type VariantProps } from "class-variance-authority";

import { Button, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Full-width contextual inline message bar with semantic tint fills, automatic
 * Phosphor status icons, accessible live-region roles, and an accent-aware
 * `Banner.Action` sub-component for buttons and links.
 */
const bannerVariants = cva("relative flex w-full ring-1", {
  variants: {
    variant: {
      default:
        "bg-info-tint text-info-tint-foreground ring-info/25",
      alert:
        "bg-warning-tint text-warning-tint-foreground ring-warning/30",
      error:
        "bg-destructive-tint text-destructive-tint-foreground ring-destructive/25",
      success:
        "bg-success-tint text-success-tint-foreground ring-success/25",
      secondary: "bg-muted text-foreground ring-border",
    },
    size: {
      base: "gap-3 rounded-lg px-4 py-3 text-sm",
      sm: "gap-2 rounded-md px-3 py-2 text-xs",
    },
  },
  defaultVariants: {
    variant: "default",
    size: "base",
  },
});

export type BannerVariant = NonNullable<
  VariantProps<typeof bannerVariants>["variant"]
>;
export type BannerSize = NonNullable<
  VariantProps<typeof bannerVariants>["size"]
>;

const variantIcons = {
  default: InfoIcon,
  alert: WarningIcon,
  error: WarningCircleIcon,
  success: CheckCircleIcon,
  secondary: InfoIcon,
} as const;

const bannerActionButtonVariantMap: Record<
  BannerVariant,
  NonNullable<ButtonProps["variant"]>
> = {
  default: "info",
  alert: "warning",
  error: "destructive",
  success: "success",
  secondary: "secondary",
};

interface BannerContextValue {
  variant: BannerVariant;
  size: BannerSize;
}

const BannerContext = React.createContext<BannerContextValue>({
  variant: "default",
  size: "base",
});

function isInlineLinkElement(node: React.ReactNode): boolean {
  if (!React.isValidElement(node)) {
    return false;
  }
  if (node.type === "a") {
    return true;
  }
  const elementType = node.type as { displayName?: string; name?: string };
  return elementType?.displayName === "Link" || elementType?.name === "Link";
}

export interface BannerProps
  extends Omit<React.ComponentProps<"div">, "title">,
    VariantProps<typeof bannerVariants> {
  /** Leading icon element. Defaults per variant; pass `null` to hide. */
  icon?: React.ReactNode;
  /** Primary heading text in structured mode. */
  title?: React.ReactNode;
  /** Secondary message body in structured mode. */
  description?: React.ReactNode;
  /** Simple text content shorthand in structured mode. */
  text?: React.ReactNode;
  /** Trailing action slot (or inline link slot in `size="sm"`). */
  action?: React.ReactNode;
}

const BannerRoot = React.forwardRef<HTMLDivElement, BannerProps>(
  (
    {
      className,
      variant,
      size,
      icon,
      title,
      description,
      text,
      action,
      role,
      children,
      ...props
    },
    ref,
  ) => {
    const resolvedVariant: BannerVariant = variant ?? "default";
    const resolvedSize: BannerSize = size ?? "base";

    const Icon = variantIcons[resolvedVariant];
    const iconNode =
      icon === null ? null : icon !== undefined ? (
        icon
      ) : (
        <Icon weight="fill" aria-hidden="true" />
      );

    const resolvedRole =
      role ??
      (resolvedVariant === "alert" || resolvedVariant === "error"
        ? "alert"
        : "status");

    const isStructured =
      title != null || description != null || text != null;
    const bodyContent = isStructured
      ? (description ?? text ?? children)
      : children;
    const renderInlineAction =
      resolvedSize === "sm" &&
      action != null &&
      isInlineLinkElement(action);
    const centerSingleLineWithTrailingAction =
      title == null && action != null && !renderInlineAction;

    const contextValue = React.useMemo<BannerContextValue>(
      () => ({ variant: resolvedVariant, size: resolvedSize }),
      [resolvedVariant, resolvedSize],
    );

    return (
      <BannerContext.Provider value={contextValue}>
        <div
          ref={ref}
          role={resolvedRole}
          data-slot="banner"
          data-variant={resolvedVariant}
          data-size={resolvedSize}
          className={cn(
            bannerVariants({ variant: resolvedVariant, size: resolvedSize }),
            centerSingleLineWithTrailingAction ? "items-center" : "items-start",
            className,
          )}
          {...props}
        >
          {iconNode != null && (
            <span
              data-slot="banner-icon"
              className={cn(
                "flex shrink-0 items-center",
                resolvedVariant === "secondary" && "text-muted-foreground",
                !centerSingleLineWithTrailingAction &&
                  (resolvedSize === "sm" ? "mt-px" : "mt-0.5"),
                resolvedSize === "sm"
                  ? "[&_svg:not([class*='size-'])]:size-3.5"
                  : "[&_svg:not([class*='size-'])]:size-4",
              )}
            >
              {iconNode}
            </span>
          )}

          {renderInlineAction ? (
            <div data-slot="banner-content" className="min-w-0 flex-1">
              {title != null && (
                <div
                  data-slot="banner-title"
                  className="font-medium leading-4"
                >
                  {title}
                </div>
              )}
              <div
                data-slot="banner-description"
                className={cn("leading-4", title != null && "mt-0.5 opacity-90")}
              >
                {bodyContent}
                {bodyContent != null && " "}
                <span data-slot="banner-actions" className="inline">
                  {action}
                </span>
              </div>
            </div>
          ) : (
            <div
              className={cn(
                "flex min-w-0 flex-1",
                resolvedSize === "sm"
                  ? "flex-wrap items-center justify-between gap-x-2 gap-y-1.5"
                  : "flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between",
              )}
            >
              {isStructured ? (
                <div
                  data-slot="banner-content"
                  className="grid min-w-0 flex-1 gap-0.5"
                >
                  {title != null && (
                    <div
                      data-slot="banner-title"
                      className={cn(
                        "font-medium",
                        resolvedSize === "sm" ? "leading-4" : "leading-5",
                      )}
                    >
                      {title}
                    </div>
                  )}
                  {bodyContent != null && (
                    <div
                      data-slot="banner-description"
                      className={cn(
                        resolvedSize === "sm" ? "leading-4" : "leading-5",
                        title != null && "opacity-90",
                      )}
                    >
                      {bodyContent}
                    </div>
                  )}
                </div>
              ) : (
                <div
                  data-slot="banner-content"
                  className={cn(
                    "min-w-0 flex-1",
                    resolvedSize === "sm" ? "leading-4" : "leading-5",
                  )}
                >
                  {children}
                </div>
              )}

              {action != null && (
                <div
                  data-slot="banner-actions"
                  className="flex shrink-0 flex-wrap items-center gap-1.5"
                >
                  {action}
                </div>
              )}
            </div>
          )}
        </div>
      </BannerContext.Provider>
    );
  },
);
BannerRoot.displayName = "Banner";

export type BannerActionVariant = "default" | "secondary" | "ghost";

export interface BannerActionProps extends Omit<ButtonProps, "variant"> {
  /**
   * Button emphasis style:
   * - `"default"`: accent-aware solid button matching the parent Banner variant.
   * - `"secondary"`: neutral secondary button.
   * - `"ghost"`: borderless transparent button (ideal for dismiss icons).
   */
  variant?: BannerActionVariant;
  /** Renders an anchor element via Base UI Button's `render` prop (blocked when disabled). */
  href?: string;
  /** Opens `href` in a new tab with `target="_blank" rel="noopener noreferrer"`. */
  external?: boolean;
  /** Anchor `target` attribute when `href` is set. */
  target?: React.HTMLAttributeAnchorTarget;
  /** Anchor `rel` attribute when `href` is set. */
  rel?: string;
}

const BannerAction = React.forwardRef<
  React.ElementRef<typeof Button>,
  BannerActionProps
>(
  (
    {
      className,
      variant = "default",
      size,
      shape,
      icon,
      children,
      href,
      external = false,
      target,
      rel,
      disabled,
      loading,
      render,
      ...props
    },
    ref,
  ) => {
    const { variant: bannerVariant, size: bannerSize } =
      React.useContext(BannerContext);

    const resolvedButtonVariant: NonNullable<ButtonProps["variant"]> =
      variant === "default"
        ? bannerActionButtonVariantMap[bannerVariant]
        : variant;

    const resolvedSize: NonNullable<ButtonProps["size"]> =
      size ?? (bannerSize === "sm" ? "xs" : "sm");

    const resolvedShape =
      shape ?? (children == null && icon != null ? "square" : undefined);

    const isDisabled = Boolean(disabled || loading);

    const anchorRender =
      href && !isDisabled ? (
        <a
          href={href}
          target={external ? (target ?? "_blank") : target}
          rel={external ? (rel ?? "noopener noreferrer") : rel}
        />
      ) : undefined;

    const resolvedRender = isDisabled ? undefined : (render ?? anchorRender);

    return (
      <Button
        ref={ref}
        variant={resolvedButtonVariant}
        size={resolvedSize}
        shape={resolvedShape}
        icon={icon}
        disabled={disabled}
        loading={loading}
        render={resolvedRender}
        data-slot="banner-action"
        data-banner-variant={bannerVariant}
        className={cn(
          variant === "ghost" &&
            "text-current hover:bg-foreground/10 hover:text-current",
          className,
        )}
        {...props}
      >
        {children}
      </Button>
    );
  },
);
BannerAction.displayName = "Banner.Action";

const Banner = Object.assign(BannerRoot, {
  Action: BannerAction,
});

export { Banner, BannerAction, bannerVariants };
