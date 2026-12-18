import * as React from "react";

import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

/**
 * Ops-console page header block (custom composition): optional breadcrumbs
 * strip, title + description on the left, actions on the right, and an
 * optional hairline bottom divider.
 */
function PageHeader({
  className,
  bordered = true,
  children,
  ...props
}: React.ComponentProps<"header"> & {
  /** Render a hairline divider beneath the header (default true). */
  bordered?: boolean;
}) {
  return (
    <header
      data-slot="page-header"
      className={cn("grid gap-3", className)}
      {...props}
    >
      {children}
      {bordered && <Separator />}
    </header>
  );
}

function PageHeaderRow({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="page-header-row"
      className={cn(
        "flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between",
        className,
      )}
      {...props}
    />
  );
}

function PageHeaderHeading({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="page-header-heading"
      className={cn("grid min-w-0 gap-1", className)}
      {...props}
    />
  );
}

function PageHeaderTitle({
  className,
  ...props
}: React.ComponentProps<"h1">) {
  return (
    <h1
      data-slot="page-header-title"
      className={cn(
        "flex flex-wrap items-center gap-2 text-xl font-semibold tracking-tight text-foreground",
        className,
      )}
      {...props}
    />
  );
}

function PageHeaderDescription({
  className,
  ...props
}: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="page-header-description"
      className={cn(
        "max-w-2xl text-sm leading-relaxed text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

function PageHeaderActions({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="page-header-actions"
      className={cn("flex shrink-0 flex-wrap items-center gap-2", className)}
      {...props}
    />
  );
}

export {
  PageHeader,
  PageHeaderRow,
  PageHeaderHeading,
  PageHeaderTitle,
  PageHeaderDescription,
  PageHeaderActions,
};
