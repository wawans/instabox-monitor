"use client";

import * as React from "react";
import { ScrollArea as BaseScrollArea } from "@base-ui/react/scroll-area";

import { cn } from "@/lib/utils";

/**
 * ScrollArea built on Base UI ScrollArea. Renders a thin overlay scrollbar
 * thumb that fades in on hover/scroll and disappears when idle.
 */
function ScrollArea({
  className,
  viewportClassName,
  orientation = "vertical",
  children,
  ...props
}: Omit<React.ComponentProps<typeof BaseScrollArea.Root>, "className"> & {
  className?: string;
  viewportClassName?: string;
  orientation?: "vertical" | "horizontal" | "both";
}) {
  const showVertical = orientation === "vertical" || orientation === "both";
  const showHorizontal = orientation === "horizontal" || orientation === "both";

  return (
    <BaseScrollArea.Root
      data-slot="scroll-area"
      className={cn("relative overflow-hidden", className)}
      {...props}
    >
      <ScrollAreaViewport className={viewportClassName}>
        <ScrollAreaContent>{children}</ScrollAreaContent>
      </ScrollAreaViewport>
      {showVertical && <ScrollAreaScrollbar orientation="vertical" />}
      {showHorizontal && <ScrollAreaScrollbar orientation="horizontal" />}
      {showVertical && showHorizontal && <ScrollAreaCorner />}
    </BaseScrollArea.Root>
  );
}

function ScrollAreaRoot({
  className,
  ...props
}: Omit<React.ComponentProps<typeof BaseScrollArea.Root>, "className"> & {
  className?: string;
}) {
  return (
    <BaseScrollArea.Root
      data-slot="scroll-area"
      className={cn("relative overflow-hidden", className)}
      {...props}
    />
  );
}

function ScrollAreaViewport({
  className,
  ...props
}: Omit<React.ComponentProps<typeof BaseScrollArea.Viewport>, "className"> & {
  className?: string;
}) {
  return (
    <BaseScrollArea.Viewport
      data-slot="scroll-area-viewport"
      className={cn(
        "h-full w-full overscroll-contain rounded-[inherit] outline-none focus-visible:ring-[1.5px] focus-visible:ring-ring/50",
        className,
      )}
      {...props}
    />
  );
}

function ScrollAreaContent({
  className,
  ...props
}: Omit<React.ComponentProps<typeof BaseScrollArea.Content>, "className"> & {
  className?: string;
}) {
  return (
    <BaseScrollArea.Content
      data-slot="scroll-area-content"
      className={cn("min-w-full", className)}
      {...props}
    />
  );
}

function ScrollAreaScrollbar({
  className,
  orientation = "vertical",
  children,
  ...props
}: Omit<React.ComponentProps<typeof BaseScrollArea.Scrollbar>, "className"> & {
  className?: string;
}) {
  return (
    <BaseScrollArea.Scrollbar
      data-slot="scroll-area-scrollbar"
      orientation={orientation}
      className={cn(
        "pointer-events-none flex touch-none select-none p-0.5 opacity-0 transition-opacity duration-150 data-[hovering]:pointer-events-auto data-[hovering]:opacity-100 data-[scrolling]:pointer-events-auto data-[scrolling]:opacity-100 data-[scrolling]:duration-75",
        orientation === "vertical" && "m-0.5 w-2",
        orientation === "horizontal" && "m-0.5 h-2 flex-col",
        className,
      )}
      {...props}
    >
      {children ?? <ScrollAreaThumb />}
    </BaseScrollArea.Scrollbar>
  );
}

function ScrollAreaThumb({
  className,
  ...props
}: Omit<React.ComponentProps<typeof BaseScrollArea.Thumb>, "className"> & {
  className?: string;
}) {
  return (
    <BaseScrollArea.Thumb
      data-slot="scroll-area-thumb"
      className={cn(
        "flex-1 rounded-full bg-foreground/20 transition-colors hover:bg-foreground/35",
        className,
      )}
      {...props}
    />
  );
}

function ScrollAreaCorner({
  className,
  ...props
}: Omit<React.ComponentProps<typeof BaseScrollArea.Corner>, "className"> & {
  className?: string;
}) {
  return (
    <BaseScrollArea.Corner
      data-slot="scroll-area-corner"
      className={cn("bg-transparent", className)}
      {...props}
    />
  );
}

export {
  ScrollArea,
  ScrollAreaRoot,
  ScrollAreaViewport,
  ScrollAreaContent,
  ScrollAreaScrollbar,
  ScrollAreaThumb,
  ScrollAreaCorner,
};
