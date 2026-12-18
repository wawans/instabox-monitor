import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import {
  DataTable,
  type DataTableColumnDef,
  DataTableColumnHeader,
} from '@/components/ui/data-table';
import { LayerCard } from '@/components/ui/layer-card';
import { Skeleton } from '@/components/ui/skeleton';
import { api, ApiError } from '@/lib/api';
import { formatDurationSeconds, formatRelativeTime } from '@/lib/format';
import { queryKeys } from '@/lib/queryKeys';
import type { ProcessItem } from '@/types/instabox';

export function VMProcessesTab({
  accountId,
  machineId,
}: {
  accountId: string;
  machineId: string;
}) {
  const query = useQuery({
    queryKey: queryKeys.vmProcesses(accountId, machineId),
    queryFn: () => api.getVMProcesses(accountId, machineId),
    enabled: Boolean(accountId && machineId),
  });

  const columns = useMemo<ReadonlyArray<DataTableColumnDef<ProcessItem>>>(
    () => [
      {
        accessorKey: 'pid',
        sortFn: 'basic',
        header: ({ column }) => <DataTableColumnHeader column={column} title="PID" />,
        cell: ({ row }) => <span className="font-mono tabular-nums">{row.original.pid}</span>,
        meta: { label: 'PID' },
      },
      {
        accessorKey: 'ppid',
        sortFn: 'basic',
        header: ({ column }) => <DataTableColumnHeader column={column} title="PPID" />,
        cell: ({ row }) => (
          <span className="font-mono text-muted-foreground tabular-nums">{row.original.ppid}</span>
        ),
        meta: { label: 'PPID' },
      },
      {
        accessorKey: 'user',
        header: ({ column }) => <DataTableColumnHeader column={column} title="USER" />,
        cell: ({ row }) => <span className="font-mono">{row.original.user}</span>,
        meta: { label: 'USER' },
      },
      {
        accessorKey: 'cpuPercent',
        sortFn: 'basic',
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="CPU%" align="right" />
        ),
        cell: ({ row }) => (
          <span className="font-mono tabular-nums">{row.original.cpuPercent.toFixed(1)}%</span>
        ),
        meta: {
          label: 'CPU%',
          headerClassName: 'text-right',
          cellClassName: 'text-right',
        },
      },
      {
        accessorKey: 'memPercent',
        sortFn: 'basic',
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="MEM%" align="right" />
        ),
        cell: ({ row }) => (
          <span className="font-mono tabular-nums">{row.original.memPercent.toFixed(1)}%</span>
        ),
        meta: {
          label: 'MEM%',
          headerClassName: 'text-right',
          cellClassName: 'text-right',
        },
      },
      {
        accessorKey: 'elapsedSeconds',
        sortFn: 'basic',
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="ELAPSED" align="right" />
        ),
        cell: ({ row }) => (
          <span className="font-mono text-muted-foreground tabular-nums">
            {formatDurationSeconds(row.original.elapsedSeconds)}
          </span>
        ),
        meta: {
          label: 'ELAPSED',
          headerClassName: 'text-right',
          cellClassName: 'text-right',
        },
      },
      {
        accessorKey: 'command',
        header: ({ column }) => <DataTableColumnHeader column={column} title="COMMAND" />,
        cell: ({ row }) => (
          <span
            className="block max-w-md truncate font-mono text-foreground"
            title={row.original.command}
          >
            {row.original.command}
          </span>
        ),
        meta: { label: 'COMMAND' },
      },
    ],
    [],
  );

  if (query.isPending) {
    return (
      <LayerCard>
        <LayerCard.Secondary className="justify-between">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-4 w-20" />
        </LayerCard.Secondary>
        <LayerCard.Primary className="gap-3">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-48 w-full" />
        </LayerCard.Primary>
      </LayerCard>
    );
  }

  if (query.isError) {
    return (
      <Alert variant="destructive" title="Failed to load processes">
        {query.error instanceof ApiError
          ? query.error.message
          : 'Unable to fetch sandbox processes.'}
      </Alert>
    );
  }

  const processes = query.data;
  const rows = processes?.processes ?? [];

  return (
    <LayerCard>
      <LayerCard.Secondary className="flex-wrap justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant={processes?.live ? 'success' : 'neutral'}
            appearance={processes?.live ? 'dot' : 'filled'}
          >
            {processes?.live ? 'Live' : 'Last-Seen'}
          </Badge>
          {processes?.capturedAt && (
            <span className="text-xs font-normal text-muted-foreground" title={processes.capturedAt}>
              Captured {formatRelativeTime(processes.capturedAt)}
            </span>
          )}
          {processes?.truncated && <Badge variant="warning">Truncated</Badge>}
        </div>
        <span className="font-mono text-xs font-normal text-muted-foreground tabular-nums">
          {rows.length} {rows.length === 1 ? 'process' : 'processes'}
        </span>
      </LayerCard.Secondary>

      <LayerCard.Primary>
        <DataTable
          data={rows}
          columns={columns}
          density="compact"
          searchable
          searchPlaceholder="Filter command, user, PID..."
          enablePagination={rows.length > 25}
          pageSize={25}
          pageSizeOptions={[10, 25, 50, 100]}
          getRowId={(row) => String(row.pid)}
          emptyTitle="No processes available"
          emptyDescription="No processes are currently recorded for this sandbox."
          aria-label="Sandbox processes"
        />
      </LayerCard.Primary>
    </LayerCard>
  );
}
