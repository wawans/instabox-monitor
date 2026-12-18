"use client";

import * as React from "react";
import { Select as BaseSelect } from "@base-ui/react/select";
import { CaretDownIcon, CheckIcon } from "@phosphor-icons/react";

import { cn } from "@/lib/utils";

/**
 * Select on Base UI. Trigger is styled like Input (control surface, line
 * ring, 1.5px/50% focus ring) so it drops into Field unchanged.
 */
const Select = BaseSelect.Root;

const SelectTrigger = React.forwardRef<
  React.ElementRef<typeof BaseSelect.Trigger>,
  React.ComponentProps<typeof BaseSelect.Trigger>
>(({ className, children, ...props }, ref) => (
  <BaseSelect.Trigger
    ref={ref}
    data-slot="select-trigger"
    className={cn(
      "flex h-9 w-full min-w-0 items-center justify-between gap-2 rounded-md bg-secondary px-3 text-sm text-foreground ring-1 ring-input transition-[color,box-shadow] outline-none data-[placeholder]:text-muted-foreground focus-visible:ring-[1.5px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 data-[popup-open]:ring-[1.5px] data-[popup-open]:ring-ring/50 aria-invalid:ring-destructive aria-invalid:focus-visible:ring-destructive/50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
      className,
    )}
    {...props}
  >
    {children ?? <BaseSelect.Value placeholder="Select…" />}
    <BaseSelect.Icon
      data-slot="select-icon"
      className="text-muted-foreground [&_svg]:size-4"
    >
      <CaretDownIcon aria-hidden />
    </BaseSelect.Icon>
  </BaseSelect.Trigger>
));
SelectTrigger.displayName = "SelectTrigger";

const SelectValue = BaseSelect.Value;

function SelectContent({
  className,
  children,
  side = "bottom",
  align = "center",
  sideOffset = 4,
  ...props
}: Omit<React.ComponentProps<typeof BaseSelect.Popup>, "side" | "align"> &
  Pick<
    React.ComponentProps<typeof BaseSelect.Positioner>,
    "side" | "align"
  > & {
    sideOffset?: number;
  }) {
  return (
    <BaseSelect.Portal>
      <BaseSelect.Positioner
        side={side}
        align={align}
        sideOffset={sideOffset}
        className="z-50 min-w-[var(--anchor-width)]"
      >
        <BaseSelect.Popup
          data-slot="select-content"
          className={cn(
            "max-h-[min(var(--available-height),320px)] min-w-36 overflow-y-auto rounded-md bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-border outline-none transition-[opacity,transform] duration-100 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0",
            className,
          )}
          {...props}
        >
          <BaseSelect.List data-slot="select-list">{children}</BaseSelect.List>
        </BaseSelect.Popup>
      </BaseSelect.Positioner>
    </BaseSelect.Portal>
  );
}

function SelectItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof BaseSelect.Item>) {
  return (
    <BaseSelect.Item
      data-slot="select-item"
      className={cn(
        "relative flex cursor-default items-center gap-2 rounded-sm py-1.5 pr-8 pl-2.5 text-sm outline-none select-none data-[highlighted]:bg-accent data-disabled:pointer-events-none data-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <BaseSelect.ItemText data-slot="select-item-text">
        {children}
      </BaseSelect.ItemText>
      <BaseSelect.ItemIndicator
        data-slot="select-item-indicator"
        className="absolute right-2 flex size-4 items-center justify-center"
      >
        <CheckIcon aria-hidden className="size-4" />
      </BaseSelect.ItemIndicator>
    </BaseSelect.Item>
  );
}

const SelectGroup = BaseSelect.Group;

function SelectGroupLabel({
  className,
  ...props
}: Omit<React.ComponentProps<typeof BaseSelect.GroupLabel>, "className"> & {
  className?: string;
}) {
  return (
    <BaseSelect.GroupLabel
      data-slot="select-group-label"
      className={cn(
        "px-2.5 py-1.5 text-xs font-medium text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

function SelectLabel({
  className,
  ...props
}: React.ComponentProps<"div">) {
  // Plain div (not BaseSelect.GroupLabel): the Base part requires a
  // Select.Group context; labels should also work standalone.
  return (
    <div
      data-slot="select-label"
      className={cn(
        "px-2.5 py-1.5 text-xs font-medium text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

function SelectSeparator({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      role="separator"
      data-slot="select-separator"
      className={cn("-mx-1 my-1 h-px bg-border", className)}
      {...props}
    />
  );
}

export {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  SelectGroup,
  SelectGroupLabel,
  SelectLabel,
  SelectSeparator,
};
