import * as React from "react";

import { Input, type InputProps } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * InputGroup (custom composition): one ring around an input plus leading/
 * trailing addons (icons, buttons, units). The ring carries focus/invalid
 * state via :focus-within / :has, exactly like Input.
 *
 *   <InputGroup>
 *     <InputGroupAddon><MagnifyingGlassIcon/></InputGroupAddon>
 *     <InputGroupInput placeholder="Search…" />
 *     <InputGroupAddon>⌘K</InputGroupAddon>
 *   </InputGroup>
 */
function InputGroup({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      role="group"
      data-slot="input-group"
      className={cn(
        "flex w-full min-w-0 items-center rounded-md bg-secondary ring-1 ring-input transition-[box-shadow] outline-none has-aria-invalid:ring-destructive has-aria-invalid:focus-within:ring-destructive/50 has-[input:disabled]:pointer-events-none has-[input:disabled]:opacity-50 focus-within:ring-[1.5px] focus-within:ring-ring/50",
        className,
      )}
      {...props}
    />
  );
}

const InputGroupInput = React.forwardRef<
  React.ElementRef<typeof Input>,
  InputProps
>(({ className, ...props }, ref) => (
  <Input
    ref={ref}
    data-slot="input-group-input"
    className={cn(
      "min-w-0 flex-1 bg-transparent shadow-none ring-0 focus-visible:ring-0 aria-invalid:ring-0",
      className,
    )}
    {...props}
  />
));
InputGroupInput.displayName = "InputGroupInput";

function InputGroupAddon({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="input-group-addon"
      className={cn(
        "flex shrink-0 items-center gap-1 px-2.5 text-sm text-muted-foreground select-none [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
        className,
      )}
      {...props}
    />
  );
}

export { InputGroup, InputGroupInput, InputGroupAddon };
