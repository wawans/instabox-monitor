import {
  ArrowsClockwiseIcon,
  CheckIcon,
  ClockCounterClockwiseIcon,
  CopyIcon,
  TerminalWindowIcon,
} from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Empty } from '@/components/ui/empty';
import { LayerCard } from '@/components/ui/layer-card';
import {
  ScrollArea,
  ScrollAreaContent,
  ScrollAreaCorner,
  ScrollAreaRoot,
  ScrollAreaScrollbar,
  ScrollAreaThumb,
  ScrollAreaViewport,
} from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { useAppToast } from '@/hooks/useAppToast';
import { api, ApiError } from '@/lib/api';
import { formatRelativeTime } from '@/lib/format';
import { queryKeys } from '@/lib/queryKeys';
import type { Operation } from '@/types/instabox';

function OperationStateBadge({ state }: { state: Operation['state'] }) {
  if (state === 'succeeded') {
    return <Badge variant="success">{state}</Badge>;
  }
  if (state === 'failed') {
    return <Badge variant="danger">{state}</Badge>;
  }
  return (
    <Badge variant="info" icon={<ArrowsClockwiseIcon className="animate-spin" aria-hidden />}>
      {state}
    </Badge>
  );
}

export function VMLogsTab({
  accountId,
  machineId,
}: {
  accountId: string;
  machineId: string;
}) {
  const toast = useAppToast();
  const [copiedConsole, setCopiedConsole] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const consoleViewportRef = useRef<HTMLDivElement | null>(null);

  const query = useQuery({
    queryKey: queryKeys.vmLogs(accountId, machineId),
    queryFn: () => api.getVMLogs(accountId, machineId, 300, 0),
    enabled: Boolean(accountId && machineId),
  });

  const logs = query.data;
  const consoleOutput = logs?.console ?? '';
  const operations = logs?.operations ?? [];

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const viewport = consoleViewportRef.current;
    if (!viewport) return;
    viewport.scrollTop = viewport.scrollHeight;
  }, [consoleOutput, logs?.consoleUnavailable]);

  const handleCopyConsole = async () => {
    const text = logs?.console ?? '';
    if (!text) return;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error('Clipboard API unavailable');
      }
      setCopiedConsole(true);
      toast.success('Copied console log');
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedConsole(false), 1500);
    } catch {
      toast.error('Clipboard unavailable');
    }
  };

  if (query.isPending) {
    return (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <LayerCard className="lg:col-span-2">
          <LayerCard.Secondary className="justify-between">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-6 w-16" />
          </LayerCard.Secondary>
          <LayerCard.Primary>
            <Skeleton className="h-96 w-full" />
          </LayerCard.Primary>
        </LayerCard>
        <LayerCard>
          <LayerCard.Secondary>
            <Skeleton className="h-4 w-36" />
          </LayerCard.Secondary>
          <LayerCard.Primary className="gap-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </LayerCard.Primary>
        </LayerCard>
      </div>
    );
  }

  if (query.isError) {
    return (
      <Alert variant="destructive" title="Failed to load console logs">
        {query.error instanceof ApiError
          ? query.error.message
          : 'Unable to fetch sandbox logs and operation history.'}
      </Alert>
    );
  }

  const orderedOperations = [...operations].reverse();

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      {/* Serial Console Log */}
      <LayerCard className="lg:col-span-2">
        <LayerCard.Secondary className="justify-between">
          <h2 className="flex items-center gap-2 text-xs font-semibold text-foreground">
            <TerminalWindowIcon className="size-4 text-primary" aria-hidden />
            Serial Console Log
          </h2>
          <Button
            variant="secondary"
            size="xs"
            disabled={!logs?.console}
            icon={
              copiedConsole ? (
                <CheckIcon className="text-success-tint-foreground" aria-hidden />
              ) : (
                <CopyIcon aria-hidden />
              )
            }
            onClick={() => void handleCopyConsole()}
          >
            {copiedConsole ? 'Copied' : 'Copy'}
          </Button>
        </LayerCard.Secondary>

        <LayerCard.Primary className="p-0">
          <ScrollAreaRoot className="h-96 bg-contrast text-background">
            <ScrollAreaViewport
              ref={consoleViewportRef}
              tabIndex={0}
              aria-label="Serial console output"
            >
              <ScrollAreaContent>
                <pre className="p-4 font-mono text-[11px] leading-relaxed whitespace-pre-wrap break-words">
                  {logs?.consoleUnavailable
                    ? `Console unavailable: ${logs.consoleUnavailable}`
                    : logs?.console || '(no console output)'}
                </pre>
              </ScrollAreaContent>
            </ScrollAreaViewport>
            <ScrollAreaScrollbar orientation="vertical">
              <ScrollAreaThumb className="bg-background/25 hover:bg-background/40" />
            </ScrollAreaScrollbar>
            <ScrollAreaScrollbar orientation="horizontal">
              <ScrollAreaThumb className="bg-background/25 hover:bg-background/40" />
            </ScrollAreaScrollbar>
            <ScrollAreaCorner />
          </ScrollAreaRoot>
        </LayerCard.Primary>
      </LayerCard>

      {/* Recent Operations */}
      <LayerCard>
        <LayerCard.Secondary>
          <h2 className="text-xs font-semibold text-foreground">
            Recent Operations ({operations.length})
          </h2>
        </LayerCard.Secondary>

        <LayerCard.Primary className="p-0">
          {orderedOperations.length === 0 ? (
            <Empty
              className="rounded-none py-10 ring-0"
              icon={<ClockCounterClockwiseIcon aria-hidden />}
              title="No operations recorded"
              description="Lifecycle operations for this sandbox will appear here."
            />
          ) : (
            <ScrollArea className="h-96">
              <div className="divide-y divide-border">
                {orderedOperations.map((op) => (
                  <div key={op.id} className="p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-foreground">{op.type}</span>
                      <OperationStateBadge state={op.state} />
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                      <span>trigger: {op.trigger || 'request'}</span>
                      <span title={op.createdAt}>{formatRelativeTime(op.createdAt)}</span>
                    </div>
                    {op.error?.message && (
                      <Alert variant="destructive" className="mt-2 px-2.5 py-2 text-xs">
                        <span className="font-mono text-[11px]">
                          {op.error.code}: {op.error.message}
                        </span>
                      </Alert>
                    )}
                  </div>
                ))}
              </div>
            </ScrollArea>
          )}
        </LayerCard.Primary>
      </LayerCard>
    </div>
  );
}
