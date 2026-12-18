import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Empty state (custom composition): centered icon, title, description, and
 * optional action. Pass any Phosphor icon as `icon`.
 */
function Empty({
  className,
  icon,
  title,
  description,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  icon?: React.ReactNode;
  title?: React.ReactNode;
  description?: React.ReactNode;
}) {
  return (
    <div
      data-slot="empty"
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-lg px-6 py-10 text-center ring-1 ring-border",
        className,
      )}
      {...props}
    >
      {icon != null && (
        <div
          data-slot="empty-icon"
          className="mb-1 flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground [&_svg]:size-5"
        >
          {icon}
        </div>
      )}
      {title != null && (
        <div data-slot="empty-title" className="text-sm font-medium">
          {title}
        </div>
      )}
      {description != null && (
        <p
          data-slot="empty-description"
          className="max-w-sm text-sm leading-relaxed text-muted-foreground"
        >
          {description}
        </p>
      )}
      {children != null && (
        <div data-slot="empty-action" className="mt-2">
          {children}
        </div>
      )}
    </div>
  );
}

export { Empty };
