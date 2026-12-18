import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Plain label for controls that are not wrapped in `Field`. Prefer `Field`
 * (field.tsx) when you also need description/error affordances.
 */
const Label = React.forwardRef<
  HTMLLabelElement,
  React.ComponentProps<"label">
>(({ className, ...props }, ref) => (
  <label
    ref={ref}
    data-slot="label"
    className={cn(
      "flex items-center gap-1.5 text-sm leading-none font-medium select-none peer-disabled:opacity-50",
      className,
    )}
    {...props}
  />
));
Label.displayName = "Label";

export { Label };
