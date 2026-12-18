"use client";

import * as React from "react";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { Tooltip as BaseTooltip } from "@base-ui/react/tooltip";
import { SidebarSimpleIcon, XIcon } from "@phosphor-icons/react";
import { cva, type VariantProps } from "class-variance-authority";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const SIDEBAR_WIDTH = "15rem";
const SIDEBAR_WIDTH_ICON = "3rem";

export interface SidebarContextValue {
  state: "expanded" | "collapsed";
  open: boolean;
  setOpen: (open: boolean) => void;
  openMobile: boolean;
  setOpenMobile: (open: boolean) => void;
  isMobile: boolean;
  toggleSidebar: () => void;
}

const SidebarContext = React.createContext<SidebarContextValue | null>(null);

function useSidebar(): SidebarContextValue {
  const ctx = React.useContext(SidebarContext);
  if (!ctx) {
    throw new Error("useSidebar must be used within a SidebarProvider.");
  }
  return ctx;
}

export interface SidebarProviderProps extends React.ComponentProps<"div"> {
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Viewport width (px) below which Sidebar switches to a mobile overlay drawer (default 768). */
  mobileBreakpoint?: number;
  /** Bind ⌘B / Ctrl+B to toggle the sidebar (default true). */
  shortcut?: boolean;
}

/**
 * Context provider for Sidebar managing desktop expand/collapse state,
 * responsive mobile overlay detection, and ⌘B/Ctrl+B keyboard shortcut.
 */
function SidebarProvider({
  defaultOpen = true,
  open: controlledOpen,
  onOpenChange,
  mobileBreakpoint = 768,
  shortcut = true,
  className,
  style,
  children,
  ...props
}: SidebarProviderProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
  const [openMobile, setOpenMobile] = React.useState(false);
  const [isMobile, setIsMobile] = React.useState(false);

  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;

  const setOpen = React.useCallback(
    (next: boolean) => {
      if (!isControlled) {
        setUncontrolledOpen(next);
      }
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange],
  );

  React.useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function")
      return;
    const mq = window.matchMedia(`(max-width: ${mobileBreakpoint - 1}px)`);
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [mobileBreakpoint]);

  const toggleSidebar = React.useCallback(() => {
    if (isMobile) {
      setOpenMobile((prev) => !prev);
    } else {
      setOpen(!open);
    }
  }, [isMobile, open, setOpen]);

  React.useEffect(() => {
    if (!shortcut || typeof window === "undefined") return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key.toLowerCase() === "b" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        toggleSidebar();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [shortcut, toggleSidebar]);

  const state: "expanded" | "collapsed" = open ? "expanded" : "collapsed";

  const value = React.useMemo<SidebarContextValue>(
    () => ({
      state,
      open,
      setOpen,
      openMobile,
      setOpenMobile,
      isMobile,
      toggleSidebar,
    }),
    [state, open, setOpen, openMobile, isMobile, toggleSidebar],
  );

  return (
    <SidebarContext.Provider value={value}>
      <BaseTooltip.Provider delay={250}>
        <div
          data-slot="sidebar-wrapper"
          data-state={state}
          style={
            {
              "--sidebar-width": SIDEBAR_WIDTH,
              "--sidebar-width-icon": SIDEBAR_WIDTH_ICON,
              ...style,
            } as React.CSSProperties
          }
          className={cn(
            "group/sidebar-wrapper flex min-h-full w-full bg-background text-foreground",
            className,
          )}
          {...props}
        >
          {children}
        </div>
      </BaseTooltip.Provider>
    </SidebarContext.Provider>
  );
}

export interface SidebarProps extends React.ComponentProps<"aside"> {
  side?: "left" | "right";
  variant?: "sidebar" | "floating" | "inset";
  collapsible?: "icon" | "offcanvas" | "none";
}

/**
 * Desktop `<aside>` rail + mobile overlay drawer navigation panel.
 */
function Sidebar({
  side = "left",
  variant = "sidebar",
  collapsible = "icon",
  className,
  children,
  ...props
}: SidebarProps) {
  const { isMobile, state, openMobile, setOpenMobile } = useSidebar();

  if (isMobile) {
    return (
      <BaseDialog.Root open={openMobile} onOpenChange={setOpenMobile}>
        <BaseDialog.Portal>
          <BaseDialog.Backdrop
            data-slot="sidebar-overlay"
            className="fixed inset-0 z-50 bg-foreground/40 transition-opacity duration-150 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0"
          />
          <BaseDialog.Popup
            data-slot="sidebar"
            data-mobile="true"
            data-side={side}
            className={cn(
              "group/sidebar flex w-[var(--sidebar-width,15rem)] max-w-[85vw] flex-col bg-card text-card-foreground shadow-lg ring-1 ring-border outline-none transition-transform duration-200",
              className,
              // Keep mobile drawer geometry locked after consumer `className` so desktop
              // positioning classes (e.g. `sticky top-0 h-svh`) cannot displace the sheet.
              "fixed inset-y-0 z-50 h-dvh",
              side === "left"
                ? "right-auto left-0 data-[ending-style]:-translate-x-full data-[starting-style]:-translate-x-full"
                : "right-0 left-auto data-[ending-style]:translate-x-full data-[starting-style]:translate-x-full",
            )}
          >
            <BaseDialog.Title className="sr-only">Navigation</BaseDialog.Title>
            <BaseDialog.Close
              aria-label="Close sidebar"
              className="absolute top-2.5 right-2.5 z-10 inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-[1.5px] focus-visible:ring-ring/50 [&_svg]:size-4"
            >
              <XIcon aria-hidden />
            </BaseDialog.Close>
            {children}
          </BaseDialog.Popup>
        </BaseDialog.Portal>
      </BaseDialog.Root>
    );
  }

  const effectiveCollapsible = collapsible === "none" ? "" : state === "collapsed" ? collapsible : "";

  return (
    <aside
      data-slot="sidebar"
      data-state={collapsible === "none" ? "expanded" : state}
      data-collapsible={effectiveCollapsible}
      data-variant={variant}
      data-side={side}
      className={cn(
        "group/sidebar relative flex shrink-0 flex-col bg-card text-card-foreground transition-[width] duration-200 ease-out",
        variant === "sidebar" &&
          (side === "left"
            ? "border-r border-border"
            : "border-l border-border"),
        variant === "floating" &&
          "m-2 rounded-lg shadow-sm ring-1 ring-border",
        variant === "inset" && "bg-background",
        collapsible === "none" && "w-[var(--sidebar-width)]",
        collapsible !== "none" && state === "expanded" && "w-[var(--sidebar-width)]",
        collapsible === "icon" && state === "collapsed" && "w-[var(--sidebar-width-icon)]",
        collapsible === "offcanvas" &&
          state === "collapsed" &&
          "w-0 overflow-hidden border-0 ring-0",
        className,
      )}
      {...props}
    >
      {children}
    </aside>
  );
}

function SidebarHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-header"
      className={cn(
        "flex shrink-0 flex-col gap-2 border-b border-border p-2.5 group-data-[mobile=true]/sidebar:min-h-12 group-data-[mobile=true]/sidebar:pr-11",
        className,
      )}
      {...props}
    />
  );
}

function SidebarContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-content"
      className={cn(
        "flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2",
        className,
      )}
      {...props}
    />
  );
}

function SidebarFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-footer"
      className={cn(
        "flex shrink-0 flex-col gap-1.5 border-t border-border p-2",
        className,
      )}
      {...props}
    />
  );
}

function SidebarGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-group"
      className={cn("flex w-full min-w-0 flex-col gap-1", className)}
      {...props}
    />
  );
}

function SidebarGroupLabel({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-group-label"
      className={cn(
        "flex h-6 shrink-0 items-center px-2 text-[11px] font-medium text-muted-foreground select-none group-data-[collapsible=icon]/sidebar:sr-only",
        className,
      )}
      {...props}
    />
  );
}

function SidebarMenu({ className, ...props }: React.ComponentProps<"ul">) {
  return (
    <ul
      data-slot="sidebar-menu"
      className={cn("flex w-full min-w-0 flex-col gap-0.5", className)}
      {...props}
    />
  );
}

function SidebarMenuItem({ className, ...props }: React.ComponentProps<"li">) {
  return (
    <li
      data-slot="sidebar-menu-item"
      className={cn("group/menu-item relative", className)}
      {...props}
    />
  );
}

const sidebarMenuButtonVariants = cva(
  "flex w-full cursor-pointer items-center gap-2 overflow-hidden rounded-md px-2 text-left text-sm font-medium text-muted-foreground transition-colors outline-none select-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-[1.5px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 data-[active=true]:bg-accent data-[active=true]:text-foreground group-data-[collapsible=icon]/sidebar:justify-center group-data-[collapsible=icon]/sidebar:px-0 [&_svg]:size-4 [&_svg]:shrink-0 [&>span:last-child]:truncate group-data-[collapsible=icon]/sidebar:[&>span]:sr-only",
  {
    variants: {
      size: {
        sm: "h-7 text-xs",
        base: "h-8 text-sm",
      },
    },
    defaultVariants: {
      size: "base",
    },
  },
);

export interface SidebarMenuButtonProps
  extends React.ComponentProps<"button">,
    VariantProps<typeof sidebarMenuButtonVariants> {
  isActive?: boolean;
  /** Tooltip label shown when collapsed to icon-rail mode. */
  tooltip?: string;
  icon?: React.ReactNode;
}

function SidebarMenuButton({
  className,
  size,
  isActive = false,
  tooltip,
  icon,
  children,
  type = "button",
  ...props
}: SidebarMenuButtonProps) {
  const { state, isMobile } = useSidebar();

  const button = (
    <button
      type={type}
      data-slot="sidebar-menu-button"
      data-size={size ?? "base"}
      data-active={isActive || undefined}
      aria-current={isActive ? "page" : undefined}
      className={cn(sidebarMenuButtonVariants({ size }), className)}
      {...props}
    >
      {icon}
      {children !== undefined && <span>{children}</span>}
    </button>
  );

  if (!tooltip || state !== "collapsed" || isMobile) {
    return button;
  }

  return (
    <BaseTooltip.Root>
      <BaseTooltip.Trigger render={button} />
      <BaseTooltip.Portal>
        <BaseTooltip.Positioner side="right" sideOffset={8} className="z-50">
          <BaseTooltip.Popup className="rounded-md bg-contrast px-2 py-1 text-xs font-medium text-background shadow-sm outline-none">
            {tooltip}
          </BaseTooltip.Popup>
        </BaseTooltip.Positioner>
      </BaseTooltip.Portal>
    </BaseTooltip.Root>
  );
}

function SidebarTrigger({
  className,
  onClick,
  ...props
}: React.ComponentProps<typeof Button>) {
  const { toggleSidebar } = useSidebar();

  return (
    <Button
      data-slot="sidebar-trigger"
      variant="ghost"
      size="sm"
      shape="square"
      aria-label="Toggle sidebar"
      className={cn("group-data-[mobile=true]/sidebar:hidden", className)}
      onClick={(event) => {
        onClick?.(event);
        toggleSidebar();
      }}
      {...props}
    >
      <SidebarSimpleIcon aria-hidden />
    </Button>
  );
}

function SidebarRail({
  className,
  ...props
}: React.ComponentProps<"button">) {
  const { isMobile, toggleSidebar } = useSidebar();

  if (isMobile) {
    return null;
  }

  return (
    <button
      type="button"
      data-slot="sidebar-rail"
      aria-label="Toggle sidebar"
      title="Toggle sidebar"
      tabIndex={-1}
      onClick={toggleSidebar}
      className={cn(
        "absolute inset-y-0 z-10 hidden w-2 cursor-col-resize transition-colors after:absolute after:inset-y-0 after:left-1/2 after:w-px after:-translate-x-1/2 hover:after:bg-ring/40 sm:block",
        "group-data-[side=left]/sidebar:-right-1 group-data-[side=right]/sidebar:-left-1",
        className,
      )}
      {...props}
    />
  );
}

function SidebarInset({ className, ...props }: React.ComponentProps<"main">) {
  return (
    <main
      data-slot="sidebar-inset"
      className={cn(
        "relative flex min-w-0 flex-1 flex-col bg-background",
        className,
      )}
      {...props}
    />
  );
}

export {
  SidebarProvider,
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarTrigger,
  SidebarRail,
  SidebarInset,
  useSidebar,
  sidebarMenuButtonVariants,
};
