import { LightningIcon } from '@phosphor-icons/react';
import { Badge } from '@/components/ui/badge';
import { LayerDialog } from '@/components/ui/layer-dialog';
import type { FleetMachine, WakeAllResponse } from '@/types/instabox';

export interface WakeCandidates {
  writable: FleetMachine[];
  readOnlySkipped: FleetMachine[];
  stoppedCount: number;
  suspendedCount: number;
}

export function computeWakeCandidates(machines: FleetMachine[]): WakeCandidates {
  const writable: FleetMachine[] = [];
  const readOnlySkipped: FleetMachine[] = [];
  for (const m of machines) {
    if (m.state !== 'stopped' && m.state !== 'suspended') continue;
    if (m.canWrite) writable.push(m);
    else readOnlySkipped.push(m);
  }
  return {
    writable,
    readOnlySkipped,
    stoppedCount: writable.filter((m) => m.state === 'stopped').length,
    suspendedCount: writable.filter((m) => m.state === 'suspended').length,
  };
}

export interface WakeAllDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  scopeLabel: string;
  scopeDescription?: string;
  candidates: WakeCandidates;
  wakingAll: boolean;
  wakeResult: WakeAllResponse | null;
  onConfirm: () => void;
}

export function WakeAllDialog({
  open,
  onOpenChange,
  scopeLabel,
  scopeDescription,
  candidates,
  wakingAll,
  wakeResult,
  onConfirm,
}: WakeAllDialogProps) {
  return (
    <LayerDialog.Root open={open} dismissDisabled={wakingAll} onOpenChange={onOpenChange}>
      <LayerDialog.Content size="base">
        <LayerDialog.Title className="flex items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-success-tint text-success-tint-foreground">
            <LightningIcon className="size-4" aria-hidden />
          </span>
          <span>Wake All Sandboxes ({scopeLabel})</span>
        </LayerDialog.Title>
        <LayerDialog.Description>
          {scopeDescription ??
            'Follows your active Fleet filters; running VMs and read-only accounts are skipped.'}
        </LayerDialog.Description>

        <LayerDialog.Body>
          {!wakeResult ? (
            <div className="space-y-2 rounded-lg bg-elevated p-3.5 text-xs ring-1 ring-border">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Stopped VMs (will Start)</span>
                <span className="font-mono font-semibold text-foreground tabular-nums">
                  {candidates.stoppedCount}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Suspended VMs (will Resume)</span>
                <span className="font-mono font-semibold text-foreground tabular-nums">
                  {candidates.suspendedCount}
                </span>
              </div>
              {candidates.readOnlySkipped.length > 0 && (
                <div className="flex items-center justify-between gap-2 text-warning-tint-foreground">
                  <span>Skipped (read-only / disabled accounts)</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {candidates.readOnlySkipped.length}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2 text-center font-mono text-xs">
                <div className="rounded-md bg-success-tint p-2.5 text-success-tint-foreground">
                  <div className="text-lg font-bold tabular-nums">{wakeResult.triggered}</div>
                  <div>Triggered</div>
                </div>
                <div className="rounded-md bg-muted p-2.5 text-muted-foreground">
                  <div className="text-lg font-bold tabular-nums">{wakeResult.skipped}</div>
                  <div>Skipped</div>
                </div>
                <div className="rounded-md bg-destructive-tint p-2.5 text-destructive-tint-foreground">
                  <div className="text-lg font-bold tabular-nums">{wakeResult.failed}</div>
                  <div>Failed</div>
                </div>
              </div>

              {wakeResult.results.length > 0 && (
                <div className="max-h-56 space-y-1.5 overflow-y-auto pr-0.5 text-xs">
                  {wakeResult.results.map((r) => (
                    <div
                      key={`${r.accountId}:${r.machineId}`}
                      className="flex items-center justify-between gap-2 rounded-md bg-elevated px-3 py-2 ring-1 ring-border"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          <span className="font-semibold text-foreground">{r.machineName}</span>
                          <span className="text-[11px] text-muted-foreground">{r.accountName}</span>
                        </div>
                        {r.error && (
                          <div className="truncate text-[11px] text-destructive-tint-foreground">
                            {r.error}
                          </div>
                        )}
                      </div>
                      <Badge
                        variant={
                          r.status === 'triggered'
                            ? 'success'
                            : r.status === 'skipped'
                              ? 'neutral'
                              : 'danger'
                        }
                        className="shrink-0"
                      >
                        {r.status} ({r.action})
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </LayerDialog.Body>

        {!wakeResult ? (
          <LayerDialog.Actions dismissLabel="Cancel">
            <LayerDialog.Action
              loading={wakingAll}
              disabled={wakingAll || candidates.writable.length === 0}
              onClick={onConfirm}
            >
              {!wakingAll && <LightningIcon aria-hidden />}
              Wake {candidates.writable.length} VM{candidates.writable.length === 1 ? '' : 's'}
            </LayerDialog.Action>
          </LayerDialog.Actions>
        ) : (
          <LayerDialog.Actions dismissLabel="Done" />
        )}
      </LayerDialog.Content>
    </LayerDialog.Root>
  );
}
