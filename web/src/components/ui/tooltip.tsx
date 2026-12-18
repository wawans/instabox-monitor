"use client";

import * as React from "react";
import { Tooltip as BaseTooltip } from "@base-ui/react/tooltip";

import { cn } from "@/lib/utils";

/**
 * Tooltip on Base UI (inverted surface: foreground bg / background text).
 * Wrap triggers in <TooltipProvider> once near the app root to share delay.
 */
const TooltipProvider = BaseTooltip.Provider;
TooltipProvider.displayName = "TooltipProvider";

const Tooltip = BaseTooltip.Root;
const TooltipTrigger = BaseTooltip.Trigger;

function TooltipContent({
  className,
  side = "top",
  align = "center",
  sideOffset = 4,
  children,
  ...props
}: Omit<React.ComponentProps<typeof BaseTooltip.Popup>, "side" | "align"> &
  Pick<
    React.ComponentProps<typeof BaseTooltip.Positioner>,
    "side" | "align"
  > & {
    sideOffset?: number;
  }) {
  return (
    <BaseTooltip.Portal>
      <BaseTooltip.Positioner
        side={side}
        align={align}
        sideOffset={sideOffset}
        className="z-50"
      >
        <BaseTooltip.Popup
          data-slot="tooltip-content"
          className={cn(
            "w-fit max-w-[min(20rem,var(--available-width))] rounded-md bg-foreground px-2.5 py-1.5 text-xs text-background shadow-md outline-none transition-[opacity,transform] duration-100 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0",
            className,
          )}
          {...props}
        >
          {children}
        </BaseTooltip.Popup>
      </BaseTooltip.Positioner>
    </BaseTooltip.Portal>
  );
}

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider };
