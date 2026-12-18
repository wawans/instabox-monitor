import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonGroupVariants = cva(
  "inline-flex w-fit [&>*]:relative [&>*:hover]:z-10 [&>*:focus-visible]:z-20",
  {
  variants: {
    orientation: {
      horizontal:
        "[&>*]:rounded-none [&>*:first-child]:rounded-l-md [&>*:last-child]:rounded-r-md [&>*:not(:first-child)]:-ml-px",
      vertical:
        "flex-col [&>*]:rounded-none [&>*:first-child]:rounded-t-md [&>*:last-child]:rounded-b-md [&>*:not(:first-child)]:-mt-px",
    },
  },
  defaultVariants: { orientation: "horizontal" },
});

export type ButtonGroupProps = Omit<React.ComponentProps<"div">, "className"> &
  VariantProps<typeof buttonGroupVariants> & { className?: string };

/** Joined buttons sharing edges (custom composition over Button). */
function ButtonGroup({ className, orientation, ...props }: ButtonGroupProps) {
  return (
    <div
      role="group"
      data-slot="button-group"
      data-orientation={orientation ?? "horizontal"}
      className={cn(buttonGroupVariants({ orientation }), className)}
      {...props}
    />
  );
}

export { ButtonGroup, buttonGroupVariants };
