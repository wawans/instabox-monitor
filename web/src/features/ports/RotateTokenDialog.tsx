import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { LayerDialog } from '@/components/ui/layer-dialog';
import { api, ApiError } from '@/lib/api';
import type { RotateTokenDialogProps } from './types';

export function RotateTokenDialog({ target, onClose, onRotated }: RotateTokenDialogProps) {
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
      const updated = await api.publishPort(target.accountId, target.machineId, {
        port: target.port.port,
        name: target.port.name,
        protocol: target.port.protocol === 'tcp' ? 'tcp' : 'http',
        access: 'private',
        rotateToken: true,
        machineName: target.machineName,
      });
      onRotated(updated);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to rotate port token');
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
        <LayerDialog.Title>Rotate Private Port Token</LayerDialog.Title>
        <LayerDialog.Description>
          {target ? (
            <>
              Generate a new access token for port{' '}
              <code className="font-mono font-semibold text-foreground">:{target.port.port}</code>
              {target.port.name ? ` (${target.port.name})` : ''} on{' '}
              <code className="font-mono font-semibold text-foreground">
                {target.machineName || target.machineId}
              </code>
              ? The previous token will stop working immediately.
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
            variant="primary"
            loading={busy}
            disabled={busy}
            onClick={() => void handleConfirm()}
          >
            Rotate Token
          </LayerDialog.Action>
        </LayerDialog.Actions>
      </LayerDialog.Content>
    </LayerDialog.Alert>
  );
}
