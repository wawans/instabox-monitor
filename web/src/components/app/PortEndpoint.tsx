import {
  ArrowSquareOutIcon,
  CheckIcon,
  CopyIcon,
  TerminalIcon,
  WarningIcon,
} from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { InlineCopyText } from '@/components/ui/inline-copy-text';
import { useAppToast } from '@/hooks/useAppToast';
import { cn } from '@/lib/utils';
import { buildTcpOpenSSLCommand, buildTcpPsqlCommand, parseTcpAddress } from '@/lib/validators';
import type { PublicPort } from '@/types/instabox';

export function PortEndpoint({
  port,
  compact = false,
  offlineAction,
}: {
  port: PublicPort;
  compact?: boolean;
  offlineAction?: ReactNode;
}) {
  const toast = useAppToast();
  const [copiedKey, setCopiedKey] = useState<'url' | 'openssl' | 'psql' | null>(null);

  const isTcp = port.protocol.toLowerCase() === 'tcp';
  const { address } = parseTcpAddress(port);
  const endpoint = isTcp ? address : port.url || port.address || '';
  const isOffline = Boolean(port.machineState && port.machineState !== 'running');

  const copyText = async (key: 'url' | 'openssl' | 'psql', value: string, label: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      toast.success(`Copied ${label}`);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
    } catch {
      toast.error('Clipboard unavailable');
    }
  };

  return (
    <div className="space-y-1.5">
      {isTcp ? (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="info" className="font-mono text-[10px] uppercase">
              TLS SNI
            </Badge>
            <InlineCopyText
              text={address || port.url}
              copyLabel="Copy host:port SNI address"
              className={cn(
                'min-w-0 [&_code]:truncate',
                compact ? 'max-w-[185px] [&_code]:text-[11px]' : 'max-w-[260px] [&_code]:text-xs',
              )}
            />
          </div>

          {address && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                variant="secondary"
                size="xs"
                className="font-mono text-[11px]"
                icon={
                  copiedKey === 'openssl' ? (
                    <CheckIcon className="text-success-tint-foreground" aria-hidden />
                  ) : (
                    <TerminalIcon aria-hidden />
                  )
                }
                title={buildTcpOpenSSLCommand(port)}
                onClick={() => void copyText('openssl', buildTcpOpenSSLCommand(port), 'openssl command')}
              >
                openssl
              </Button>
              <Button
                variant="secondary"
                size="xs"
                className="font-mono text-[11px]"
                icon={
                  copiedKey === 'psql' ? (
                    <CheckIcon className="text-success-tint-foreground" aria-hidden />
                  ) : (
                    <CopyIcon aria-hidden />
                  )
                }
                title={buildTcpPsqlCommand(port)}
                onClick={() => void copyText('psql', buildTcpPsqlCommand(port), 'psql command')}
              >
                psql
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className={cn('flex items-center gap-1', compact ? 'flex-nowrap' : 'flex-wrap')}>
          {port.url ? (
            <a
              href={port.url}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                'min-w-0 truncate font-mono text-primary hover:underline',
                compact ? 'max-w-[175px] text-[11px]' : 'max-w-[260px] text-xs',
              )}
              title={port.url}
            >
              {port.url}
            </a>
          ) : (
            <span className={cn('font-mono text-foreground', compact ? 'text-[11px]' : 'text-xs')}>
              {endpoint}
            </span>
          )}

          {endpoint && (
            <Button
              variant="ghost"
              size="xs"
              shape="square"
              aria-label="Copy endpoint URL"
              title="Copy URL"
              onClick={() => void copyText('url', endpoint, 'endpoint URL')}
            >
              {copiedKey === 'url' ? (
                <CheckIcon className="text-success-tint-foreground" aria-hidden />
              ) : (
                <CopyIcon aria-hidden />
              )}
            </Button>
          )}

          {port.url && (
            <Button
              variant="ghost"
              size="xs"
              shape="square"
              aria-label="Open endpoint URL in new tab"
              title="Open URL"
              render={<a href={port.url} target="_blank" rel="noopener noreferrer" />}
            >
              <ArrowSquareOutIcon aria-hidden />
            </Button>
          )}
        </div>
      )}

      {(isOffline || offlineAction || (!isTcp && port.access === 'private')) && (
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          {isOffline && (
            <Badge
              variant="warning"
              icon={<WarningIcon aria-hidden />}
              title="Endpoint returns HTTP 503 while sandbox is stopped or suspended"
            >
              VM {port.machineState} (503)
            </Badge>
          )}
          {offlineAction}
          {!isTcp && port.access === 'private' && (
            <span className="text-muted-foreground">
              {compact ? 'Token hidden' : 'Token hidden (rotate to reissue)'}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
