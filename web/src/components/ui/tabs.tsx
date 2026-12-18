"use client";

import * as React from "react";
import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

type TabsStyleContextValue = {
  variant: "default" | "outline" | "underline";
  size: "base" | "sm";
};

const TabsStyleContext = React.createContext<TabsStyleContextValue>({
  variant: "default",
  size: "base",
});

const Tabs = React.forwardRef<
  React.ElementRef<typeof BaseTabs.Root>,
  React.ComponentProps<typeof BaseTabs.Root>
>(({ className, ...props }, ref) => (
  <BaseTabs.Root
    ref={ref}
    data-slot="tabs"
    className={cn("flex flex-col gap-3", className)}
    {...props}
  />
));
Tabs.displayName = "Tabs";

const tabsListVariants = cva(
  "relative inline-flex w-fit items-center text-muted-foreground",
  {
    variants: {
      variant: {
        default: "gap-1 rounded-lg bg-accent p-1 ring-1 ring-border",
        outline: "gap-1 rounded-lg bg-transparent p-1 ring-1 ring-border",
        underline: "gap-3 border-b border-border bg-transparent p-0",
      },
      size: {
        base: "",
        sm: "",
      },
    },
    defaultVariants: { variant: "default", size: "base" },
  },
);

export type TabsListProps = Omit<
  React.ComponentProps<typeof BaseTabs.List>,
  "className"
> &
  VariantProps<typeof tabsListVariants> & { className?: string };

const TabsList = React.forwardRef<
  React.ElementRef<typeof BaseTabs.List>,
  TabsListProps
>(({ className, variant = "default", size = "base", children, ...props }, ref) => {
  const resolvedVariant = variant ?? "default";
  const resolvedSize = size ?? "base";

  return (
    <TabsStyleContext.Provider
      value={{ variant: resolvedVariant, size: resolvedSize }}
    >
      <BaseTabs.List
        ref={ref}
        data-slot="tabs-list"
        data-variant={resolvedVariant}
        data-size={resolvedSize}
        className={cn(
          tabsListVariants({ variant: resolvedVariant, size: resolvedSize }),
          className,
        )}
        {...props}
      >
        {children}
        <BaseTabs.Indicator
          data-slot="tabs-indicator"
          className={cn(
            "pointer-events-none absolute transition-[transform,width] duration-150 ease-out",
            resolvedVariant === "underline"
              ? "bottom-[-1px] left-0 h-0.5 w-[var(--active-tab-width)] translate-x-[var(--active-tab-left)] rounded-full bg-foreground"
              : "top-1 bottom-1 left-0 z-0 w-[var(--active-tab-width)] translate-x-[var(--active-tab-left)] rounded-md bg-card shadow-sm ring-1 ring-input",
          )}
        />
      </BaseTabs.List>
    </TabsStyleContext.Provider>
  );
});
TabsList.displayName = "TabsList";

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof BaseTabs.Tab>,
  React.ComponentProps<typeof BaseTabs.Tab>
>(({ className, ...props }, ref) => {
  const { variant, size } = React.useContext(TabsStyleContext);

  return (
    <BaseTabs.Tab
      ref={ref}
      data-slot="tabs-trigger"
      className={cn(
        // Base UI marks the active tab with `data-active` (not data-selected).
        "relative z-10 inline-flex cursor-pointer items-center justify-center gap-1.5 font-medium whitespace-nowrap transition-colors outline-none select-none hover:text-foreground focus-visible:ring-[1.5px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 data-[active]:font-semibold data-[active]:text-foreground [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
        variant === "underline"
          ? size === "sm"
            ? "rounded-sm px-0.5 pb-1.5 text-xs"
            : "rounded-sm px-0.5 pb-2 text-sm"
          : size === "sm"
            ? "rounded-md px-2 py-1 text-xs"
            : "rounded-md px-3 py-1.5 text-sm",
        className,
      )}
      {...props}
    />
  );
});
TabsTrigger.displayName = "TabsTrigger";

const TabsContent = React.forwardRef<
  React.ElementRef<typeof BaseTabs.Panel>,
  React.ComponentProps<typeof BaseTabs.Panel>
>(({ className, ...props }, ref) => (
  <BaseTabs.Panel
    ref={ref}
    data-slot="tabs-content"
    className={cn(
      "outline-none focus-visible:ring-[1.5px] focus-visible:ring-ring/50",
      className,
    )}
    {...props}
  />
));
TabsContent.displayName = "TabsContent";

export { Tabs, TabsList, TabsTrigger, TabsContent, tabsListVariants };
