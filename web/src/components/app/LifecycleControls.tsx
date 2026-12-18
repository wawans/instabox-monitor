import { ArrowsClockwiseIcon, LightningIcon, PauseIcon, PlayIcon, SquareIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field } from '@/components/ui/field';
import { LayerDialog } from '@/components/ui/layer-dialog';
import { useActiveOps } from '@/hooks/useActiveOps';
import { useAppToast } from '@/hooks/useAppToast';
import { api, ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { Operation } from '@/types/instabox';

export function LifecycleControls({
  accountId,
  machineId,
  machineName,
  state,
  canWrite,
  readOnlyReason,
  activeOperation,
  mobileFullWidth = false,
  onOperationStarted,
  onError,
}: {
  accountId: string;
  machineId: string;
  machineName: string;
  state: string;
  canWrite: boolean;
  readOnlyReason?: string;
  activeOperation?: Operation;
  mobileFullWidth?: boolean;
  onOperationStarted?: (op: Operation) => void;
  onError?: (msg: string) => void;
}) {
  const { recordOperation } = useActiveOps();
  const toast = useAppToast();

  const [busy, setBusy] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<'stop' | 'suspend' | null>(null);
  const [forceStop, setForceStop] = useState(false);

  const isTransitioning =
    state === 'creating' ||
    state === 'starting' ||
    state === 'stopping' ||
    state === 'suspending' ||
    state === 'resuming' ||
    state === 'deleting' ||
    activeOperation?.state === 'queued' ||
    activeOperation?.state === 'running';

  const disabledReason = !canWrite
    ? readOnlyReason || 'Account is read-only or lacks machines:write scope'
    : isTransitioning
      ? `Operation in progress (${activeOperation?.phase || state})`
      : undefined;

  const runAction = async (action: 'start' | 'stop' | 'suspend' | 'resume', force = false) => {
    setBusy(action);
    try {
      const op = await api.vmAction(accountId, machineId, action, { force, machineName });
      recordOperation(accountId, machineId, op);
      onOperationStarted?.(op);
      const label =
        action === 'start'
          ? 'Start requested'
          : action === 'resume'
            ? 'Resume requested'
            : action === 'suspend'
              ? 'Pause requested'
              : force
                ? 'Force stop requested'
                : 'Stop requested';
      toast.info(label, machineName);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : `Failed to ${action} ${machineName}`;
      toast.error(`Action failed`, msg);
      onError?.(msg);
    } finally {
      setBusy(null);
      setConfirmAction(null);
      setForceStop(false);
    }
  };

  const btnSize = mobileFullWidth ? 'base' : 'xs';
  const btnClass = mobileFullWidth ? 'flex-1' : undefined;

  return (
    <>
      <div
        data-stop-row-click
        className={cn('flex items-center gap-1.5', mobileFullWidth ? 'w-full' : 'justify-end')}
        onClick={(e) => e.stopPropagation()}
      >
        {isTransitioning && (
          <Badge variant="info" icon={<ArrowsClockwiseIcon className="animate-spin" aria-hidden />}>
            {activeOperation?.phase || state}
          </Badge>
        )}

        {!isTransitioning && state === 'stopped' && (
          <Button
            variant="success"
            size={btnSize}
            className={btnClass}
            disabled={!canWrite || busy !== null}
            loading={busy === 'start'}
            icon={<PlayIcon aria-hidden />}
            title={disabledReason || 'Start sandbox (1-click)'}
            onClick={() => void runAction('start')}
          >
            Start
          </Button>
        )}

        {!isTransitioning && state === 'suspended' && (
          <Button
            variant="info"
            size={btnSize}
            className={btnClass}
            disabled={!canWrite || busy !== null}
            loading={busy === 'resume'}
            icon={<LightningIcon aria-hidden />}
            title={disabledReason || 'Wake / Resume paused sandbox (1-click)'}
            onClick={() => void runAction('resume')}
          >
            Resume
          </Button>
        )}

        {!isTransitioning && state === 'running' && (
          <>
            <Button
              variant="secondary"
              size={btnSize}
              className={btnClass}
              disabled={!canWrite || busy !== null}
              loading={busy === 'suspend'}
              icon={<PauseIcon aria-hidden />}
              title={disabledReason || 'Pause (suspend) sandbox keeping running processes'}
              onClick={() => setConfirmAction('suspend')}
            >
              Pause
            </Button>
            <Button
              variant="secondary-destructive"
              size={btnSize}
              className={btnClass}
              disabled={!canWrite || busy !== null}
              loading={busy === 'stop'}
              icon={<SquareIcon aria-hidden />}
              title={disabledReason || 'Stop sandbox'}
              onClick={() => {
                setForceStop(false);
                setConfirmAction('stop');
              }}
            >
              Stop
            </Button>
          </>
        )}

        {!isTransitioning && state === 'error' && (
          <Button
            variant="secondary"
            size={btnSize}
            className={btnClass}
            disabled={!canWrite || busy !== null}
            loading={busy === 'start'}
            icon={<PlayIcon aria-hidden />}
            title={disabledReason || 'Attempt to start sandbox'}
            onClick={() => void runAction('start')}
          >
            Start
          </Button>
        )}
      </div>

      <LayerDialog.Alert
        open={confirmAction !== null}
        dismissDisabled={busy !== null}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmAction(null);
            setForceStop(false);
          }
        }}
      >
        <LayerDialog.Content size="sm">
          <LayerDialog.Title>
            {confirmAction === 'stop' ? 'Stop Sandbox' : 'Pause Sandbox'}
          </LayerDialog.Title>
          <LayerDialog.Description>
            {confirmAction === 'stop' ? (
              <>
                Shut down <code className="font-mono font-medium text-foreground">{machineName}</code>? Running
                processes will terminate; persistent files in <code className="font-mono">/data</code> are preserved.
              </>
            ) : (
              <>
                Pause <code className="font-mono font-medium text-foreground">{machineName}</code>? Memory and running
                processes will be suspended and can be resumed later.
              </>
            )}
          </LayerDialog.Description>
          {confirmAction === 'stop' && (
            <LayerDialog.Body>
              <div className="rounded-md bg-destructive-tint p-3 ring-1 ring-destructive/25">
                <Field
                  controlFirst
                  label="Force stop immediately (now=true)"
                  description="Use only if the VM is hung on graceful shutdown."
                >
                  <Checkbox
                    checked={forceStop}
                    disabled={busy !== null}
                    onCheckedChange={(checked) => setForceStop(Boolean(checked))}
                  />
                </Field>
              </div>
            </LayerDialog.Body>
          )}
          <LayerDialog.Actions>
            <LayerDialog.Action
              variant={confirmAction === 'stop' ? 'destructive' : 'primary'}
              loading={busy !== null}
              disabled={busy !== null}
              onClick={() => {
                if (!confirmAction) return;
                void runAction(confirmAction, confirmAction === 'stop' && forceStop);
              }}
            >
              {confirmAction === 'stop' ? (forceStop ? 'Force Stop' : 'Stop VM') : 'Pause VM'}
            </LayerDialog.Action>
          </LayerDialog.Actions>
        </LayerDialog.Content>
      </LayerDialog.Alert>
    </>
  );
}
