import * as React from "react";

import { cn } from "@/lib/utils";

/** Keyboard key cap (custom composition). */
function Kbd({ className, ...props }: React.ComponentProps<"kbd">) {
  return (
    <kbd
      data-slot="kbd"
      className={cn(
        "inline-flex h-5 items-center gap-1 rounded-[4px] bg-muted px-1.5 font-mono text-[10px] font-medium text-muted-foreground shadow-xs ring-1 ring-border select-none [&_svg]:size-3",
        className,
      )}
      {...props}
    />
  );
}

export { Kbd };
