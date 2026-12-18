"use client";

import * as React from "react";
import { Collapsible as BaseCollapsible } from "@base-ui/react/collapsible";
import { CaretDownIcon } from "@phosphor-icons/react";

import { cn } from "@/lib/utils";

const Collapsible = React.forwardRef<
  React.ElementRef<typeof BaseCollapsible.Root>,
  React.ComponentProps<typeof BaseCollapsible.Root>
>(({ className, ...props }, ref) => (
  <BaseCollapsible.Root
    ref={ref}
    data-slot="collapsible"
    className={cn("w-full", className)}
    {...props}
  />
));
Collapsible.displayName = "Collapsible";

const CollapsibleTrigger = React.forwardRef<
  React.ElementRef<typeof BaseCollapsible.Trigger>,
  React.ComponentProps<typeof BaseCollapsible.Trigger>
>(({ className, children, ...props }, ref) => (
  <BaseCollapsible.Trigger
    ref={ref}
    data-slot="collapsible-trigger"
    className={cn(
      "flex items-center gap-1.5 text-sm font-medium outline-none transition-colors hover:text-muted-foreground focus-visible:ring-[1.5px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground [&_svg]:transition-transform data-[panel-open]:[&>svg]:rotate-180",
      className,
    )}
    {...props}
  >
    {children}
    <CaretDownIcon aria-hidden />
  </BaseCollapsible.Trigger>
));
CollapsibleTrigger.displayName = "CollapsibleTrigger";

const CollapsibleContent = React.forwardRef<
  React.ElementRef<typeof BaseCollapsible.Panel>,
  React.ComponentProps<typeof BaseCollapsible.Panel>
>(({ className, ...props }, ref) => (
  <BaseCollapsible.Panel
    ref={ref}
    data-slot="collapsible-content"
    className={cn(
      "h-[var(--collapsible-panel-height)] transition-[height] duration-200 ease-out data-[ending-style]:h-0 data-[ending-style]:overflow-hidden data-[starting-style]:h-0 data-[starting-style]:overflow-hidden",
      className,
    )}
    {...props}
  />
));
CollapsibleContent.displayName = "CollapsibleContent";

export { Collapsible, CollapsibleTrigger, CollapsibleContent };
