import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { LayerDialog } from '@/components/ui/layer-dialog';
import { api, ApiError } from '@/lib/api';
import type { UnpublishPortDialogProps } from './types';

export function UnpublishPortDialog({ target, onClose, onUnpublished }: UnpublishPortDialogProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
    setBusy(false);
  }, [target]);

  const handleConfirm = async () => {
    if (!target) return;
    setBusy(true);
    setError('');
    try {
      await api.unpublishPort(target.accountId, target.machineId, target.port.port, target.machineName);
      onUnpublished();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to unpublish port');
    } finally {
      setBusy(false);
    }
  };

  return (
    <LayerDialog.Alert
      open={Boolean(target)}
      dismissDisabled={busy}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <LayerDialog.Content size="sm">
        <LayerDialog.Title>
          {target ? `Unpublish Port :${target.port.port}` : 'Unpublish Port'}
        </LayerDialog.Title>
        <LayerDialog.Description>
          {target ? (
            <>
              Remove published endpoint{' '}
              <code className="font-mono font-semibold text-foreground">
                {target.port.address || target.port.url}
              </code>{' '}
              from{' '}
              <code className="font-mono font-semibold text-foreground">
                {target.machineName || target.machineId}
              </code>
              ? External requests will return <code className="font-mono">404</code> immediately.
            </>
          ) : null}
        </LayerDialog.Description>
        {error && (
          <LayerDialog.Body>
            <Alert variant="destructive">{error}</Alert>
          </LayerDialog.Body>
        )}
        <LayerDialog.Actions>
          <LayerDialog.Action
            variant="destructive"
            loading={busy}
            disabled={busy}
            onClick={() => void handleConfirm()}
          >
            Unpublish Port
          </LayerDialog.Action>
        </LayerDialog.Actions>
      </LayerDialog.Content>
    </LayerDialog.Alert>
  );
}
