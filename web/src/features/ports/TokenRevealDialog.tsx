import { ArrowSquareOutIcon, ShieldWarningIcon } from '@phosphor-icons/react';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { ClipboardText } from '@/components/ui/clipboard-text';
import { LayerDialog } from '@/components/ui/layer-dialog';
import type { PublicPort } from '@/types/instabox';
import type { TokenRevealDialogProps } from './types';

export function TokenRevealContent({ port }: { port: PublicPort }) {
  const token = port.token || '';
  const tokenUrl = port.tokenUrl || '';
  const curlCmd = token
    ? `curl -H "Authorization: Bearer ${token}" "${port.url}"`
    : tokenUrl
      ? `curl "${tokenUrl}"`
      : '';

  return (
    <div className="grid gap-4">
      <Alert
        variant="warning"
        icon={<ShieldWarningIcon weight="fill" aria-hidden />}
        title="Save this secret now (Zero-Leak Policy)"
      >
        InstaBox only returns private port tokens once on creation or rotation. InstaBox Monitor does not store tokens
        in memory, database snapshots, or logs — if lost, rotate the token to issue a new one.
      </Alert>

      {tokenUrl && (
        <div className="grid gap-1.5">
          <ClipboardText
            title="Authenticated URL (?_token=...)"
            text={tokenUrl}
            masked
            copyLabel="Copy authenticated URL"
          />
          <div className="flex justify-end">
            <a
              href={tokenUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: 'secondary', size: 'xs' })}
            >
              <ArrowSquareOutIcon aria-hidden />
              Open Authenticated URL
            </a>
          </div>
        </div>
      )}

      {token && (
        <ClipboardText
          title="Bearer Token"
          text={token}
          masked
          copyLabel="Copy bearer token"
        />
      )}

      {curlCmd && (
        <ClipboardText
          title="cURL Example"
          text={curlCmd}
          masked
          copyLabel="Copy cURL example"
        />
      )}
    </div>
  );
}

export function TokenRevealDialog({ port, machineName, onClose }: TokenRevealDialogProps) {
  return (
    <LayerDialog.Root
      open={Boolean(port)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <LayerDialog.Content size="base">
        <LayerDialog.Title>One-Time Private Port Credentials</LayerDialog.Title>
        <LayerDialog.Description>
          {port ? (
            <>
              Port <code className="font-mono font-semibold text-foreground">:{port.port}</code>
              {port.name ? ` (${port.name})` : ''}
              {machineName ? (
                <>
                  {' '}
                  on <code className="font-mono font-semibold text-foreground">{machineName}</code>
                </>
              ) : null}
            </>
          ) : null}
        </LayerDialog.Description>
        {port && (
          <LayerDialog.Body>
            <TokenRevealContent port={port} />
          </LayerDialog.Body>
        )}
        <LayerDialog.Actions dismissLabel="Close">
          <LayerDialog.Action onClick={onClose}>
            I&apos;ve Saved the Credentials
          </LayerDialog.Action>
        </LayerDialog.Actions>
      </LayerDialog.Content>
    </LayerDialog.Root>
  );
}
