"use client";

import * as React from "react";
import { Field as BaseField } from "@base-ui/react/field";
import { InfoIcon } from "@phosphor-icons/react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/**
 * Field wrapper: composes a control with label, optional tooltip, description, and error.
 *
 * Convenience form:
 *   <Field label="Email" description="We never share it." required={false}>
 *     <Input name="email" type="email" />
 *   </Field>
 *
 * `required={false}` (explicitly) shows a muted "(optional)" marker; plain
 * `required` shows "*". Put `required` on the control itself for validation.
 * When `error` is passed it is shown unconditionally and the description is
 * hidden. Without `error`, validation messages come from
 * Base UI Field state (native ValidityState / `validate` on Field.Root).
 *
 * For custom layouts compose the subcomponents: FieldLabel, FieldDescription,
 * FieldError inside <FieldRoot>.
 */

export interface FieldProps
  extends Omit<
    React.ComponentProps<typeof BaseField.Root>,
    "className" | "children"
  > {
  className?: string;
  /** Label content rendered above the control (unless `hideLabel`). */
  label?: React.ReactNode;
  /** Optional info-icon tooltip displayed next to the label. */
  labelTooltip?: React.ReactNode;
  /** Helper text below the control. Hidden when `error` is present. */
  description?: React.ReactNode;
  /** Error message shown unconditionally. Omit for validation-driven errors. */
  error?: React.ReactNode;
  /**
   * `false` → muted "(optional)" after the label. `true` → "*" marker.
   * `undefined` → no marker.
   */
  required?: boolean;
  /** Skip the <label> element (control provides its own accessible name). */
  hideLabel?: boolean;
  /** Render the control before the label (checkbox/switch layouts). */
  controlFirst?: boolean;
  children: React.ReactNode;
}

function Field({
  className,
  label,
  labelTooltip,
  description,
  error,
  required,
  hideLabel = false,
  controlFirst = false,
  children,
  invalid,
  ...props
}: FieldProps) {
  const labelNode = !hideLabel && label != null && (
    <div className="flex items-center gap-1">
      <FieldLabel>
        {label}
        {required === false && (
          <span className="font-normal text-muted-foreground">(optional)</span>
        )}
        {required === true && (
          <>
            <span aria-hidden className="text-destructive">
              *
            </span>
            <span className="sr-only">(required)</span>
          </>
        )}
      </FieldLabel>
      {labelTooltip != null && (
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                type="button"
                aria-label="More information"
                className="inline-flex size-4 cursor-pointer items-center justify-center rounded-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-[1.5px] focus-visible:ring-ring/50 [&_svg]:size-3.5"
              >
                <InfoIcon aria-hidden />
              </button>
            }
          />
          <TooltipContent>{labelTooltip}</TooltipContent>
        </Tooltip>
      )}
    </div>
  );

  const messageNode = error != null ? (
    <FieldError match={true}>{error}</FieldError>
  ) : (
    <>
      <FieldError />
      {description != null && (
        <FieldDescription>{description}</FieldDescription>
      )}
    </>
  );

  return (
    <BaseField.Root
      data-slot="field"
      invalid={error != null ? true : invalid}
      className={cn(
        controlFirst ? "flex items-start gap-2.5" : "flex flex-col gap-1.5",
        className,
      )}
      {...props}
    >
      {controlFirst ? (
        <>
          {children}
          <div className="grid flex-1 gap-1">
            {labelNode}
            {messageNode}
          </div>
        </>
      ) : (
        <>
          {labelNode}
          {children}
          {messageNode}
        </>
      )}
    </BaseField.Root>
  );
}

const FieldRoot = BaseField.Root;
FieldRoot.displayName = "FieldRoot";

function FieldLabel({
  className,
  ...props
}: React.ComponentProps<typeof BaseField.Label>) {
  return (
    <BaseField.Label
      data-slot="field-label"
      className={cn(
        "flex items-center gap-1 text-sm leading-none font-medium select-none",
        className,
      )}
      {...props}
    />
  );
}

function FieldDescription({
  className,
  ...props
}: React.ComponentProps<typeof BaseField.Description>) {
  return (
    <BaseField.Description
      data-slot="field-description"
      className={cn("text-xs leading-relaxed text-muted-foreground", className)}
      {...props}
    />
  );
}

function FieldError({
  className,
  match,
  ...props
}: React.ComponentProps<typeof BaseField.Error>) {
  return (
    <BaseField.Error
      data-slot="field-error"
      match={match}
      className={cn(
        "text-xs font-medium text-destructive-tint-foreground",
        className,
      )}
      {...props}
    />
  );
}

export { Field, FieldRoot, FieldLabel, FieldDescription, FieldError };
