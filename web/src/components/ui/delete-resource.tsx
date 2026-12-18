"use client";

import * as React from "react";

import { Alert } from "@/components/ui/alert";
import { FieldLabel, FieldRoot } from "@/components/ui/field";
import { InlineCopyText } from "@/components/ui/inline-copy-text";
import { Input } from "@/components/ui/input";
import { LayerDialog } from "@/components/ui/layer-dialog";

export interface DeleteResourceDialogProps {
  /** Exact name of the resource being deleted (used for typed confirmation). */
  resourceName: string;
  /** Human-readable resource type (e.g. "project", "database", "API token"). */
  resourceType?: string;
  title?: string;
  description?: string;
  confirmLabel?: string;
  /** Require typing `resourceName` before enabling the delete action (default true). */
  requireConfirmation?: boolean;
  /** Case-sensitive name matching (default true). */
  caseSensitive?: boolean;
  /** Dialog width preset (default "sm"). */
  size?: "sm" | "base";
  /** Controlled loading state (falls back to internal async promise state). */
  isDeleting?: boolean;
  /** Inline error banner displayed when deletion fails. */
  errorMessage?: React.ReactNode;
  /** Render element passed to LayerDialog.Trigger. */
  trigger?: React.ReactElement;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Called when the user confirms deletion. */
  onConfirm?: () => void | Promise<void>;
  /** Optional extra details / impact warning rendered inside the body. */
  children?: React.ReactNode;
}

/**
 * DeleteResourceDialog (Tier 4 block): composes LayerDialog.Alert + Field +
 * InlineCopyText + Input for high-impact destructive confirmations with typed
 * name verification, controlled loading, and inline error feedback.
 */
function DeleteResourceDialog({
  resourceName,
  resourceType = "resource",
  title,
  description,
  confirmLabel,
  requireConfirmation = true,
  caseSensitive = true,
  size = "sm",
  isDeleting,
  errorMessage,
  trigger,
  open: controlledOpen,
  onOpenChange,
  onConfirm,
  children,
}: DeleteResourceDialogProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(false);
  const [typed, setTyped] = React.useState("");
  const [internalBusy, setInternalBusy] = React.useState(false);

  const open = controlledOpen ?? uncontrolledOpen;
  const busy = isDeleting ?? internalBusy;

  const setOpen = (next: boolean) => {
    if (!next && busy) return;
    if (!next) {
      setTyped("");
      setInternalBusy(false);
    }
    if (controlledOpen === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };

  const matches = caseSensitive
    ? typed === resourceName
    : typed.toLowerCase() === resourceName.toLowerCase();
  const canConfirm = !requireConfirmation || matches;

  const handleConfirm = async () => {
    if (!canConfirm || busy) return;
    try {
      setInternalBusy(true);
      await onConfirm?.();
      if (isDeleting === undefined) setOpen(false);
    } finally {
      setInternalBusy(false);
    }
  };

  return (
    <LayerDialog.Alert
      open={open}
      onOpenChange={setOpen}
      dismissDisabled={busy}
    >
      {trigger && <LayerDialog.Trigger render={trigger} />}
      <LayerDialog.Content size={size} data-slot="delete-resource-dialog">
        <LayerDialog.Title>
          {title ?? `Delete ${resourceType}`}
        </LayerDialog.Title>
        <LayerDialog.Description>
          {description ??
            `This permanently deletes "${resourceName}" and cannot be undone.`}
        </LayerDialog.Description>
        <LayerDialog.Body>
          <div className="grid gap-4">
            {children}
            {errorMessage && (
              <Alert variant="destructive" title="Deletion failed">
                {errorMessage}
              </Alert>
            )}
            {requireConfirmation && (
              <FieldRoot className="flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-1.5 text-sm">
                  <FieldLabel>Type</FieldLabel>
                  <InlineCopyText
                    text={resourceName}
                    copyLabel={`Copy ${resourceName}`}
                    className="rounded bg-muted px-1.5 py-0.5"
                  />
                  <span className="font-medium">to confirm</span>
                </div>
                <Input
                  value={typed}
                  disabled={busy}
                  onChange={(e) => setTyped(e.target.value)}
                  placeholder={resourceName}
                  autoComplete="off"
                  spellCheck={false}
                />
              </FieldRoot>
            )}
          </div>
        </LayerDialog.Body>
        <LayerDialog.Actions>
          <LayerDialog.Action
            variant="destructive"
            disabled={!canConfirm || busy}
            loading={busy}
            onClick={handleConfirm}
          >
            {confirmLabel ?? `Delete ${resourceType}`}
          </LayerDialog.Action>
        </LayerDialog.Actions>
      </LayerDialog.Content>
    </LayerDialog.Alert>
  );
}

/** Shorthand alias for DeleteResourceDialog. */
const DeleteResource = DeleteResourceDialog;

export { DeleteResourceDialog, DeleteResource };
