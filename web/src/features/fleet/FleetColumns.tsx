import { CheckIcon, CopyIcon, GlobeIcon } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import { LifecycleControls } from '@/components/app/LifecycleControls';
import { VMStateBadge, VMWarningBadges } from '@/components/app/StatusBadges';
import { TelemetryMeter } from '@/components/app/TelemetryMeter';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTableColumnHeader, type DataTableColumnDef } from '@/components/ui/data-table';
import { useAppToast } from '@/hooks/useAppToast';
import { formatMemMiB, formatRelativeTime, formatUptime } from '@/lib/format';
import { vmKey } from '@/lib/validators';
import type { FleetMachine, Operation } from '@/types/instabox';

export function CopyVMIdButton({ id }: { id: string }) {
  const toast = useAppToast();
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const handleCopy = async (event: React.MouseEvent) => {
    event.stopPropagation();
    try {
      await navigator.clipboard.writeText(id);
      setCopied(true);
      toast.success('Copied sandbox ID', id);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error('Clipboard unavailable');
    }
  };

  return (
    <Button
      type="button"
      variant="ghost"
      size="xs"
      shape="square"
      data-stop-row-click
      aria-label={`Copy sandbox ID ${id}`}
      title={copied ? 'Copied' : `Copy ${id}`}
      className="size-5 shrink-0 text-muted-foreground hover:text-foreground [&_svg]:size-3"
      onClick={(e) => void handleCopy(e)}
    >
      {copied ? (
        <CheckIcon aria-hidden className="text-success-tint-foreground" />
      ) : (
        <CopyIcon aria-hidden />
      )}
    </Button>
  );
}

export function createFleetColumns({
  activeOps,
}: {
  activeOps: Record<string, Operation>;
}): DataTableColumnDef<FleetMachine>[] {
  return [
    {
      id: 'name',
      accessorKey: 'name',
      enableSorting: true,
      sortFn: 'alphanumeric',
      meta: { label: 'Sandbox / Account' },
      header: ({ column }) => <DataTableColumnHeader column={column} title="Sandbox / Account" />,
      cell: ({ row }) => {
        const vm = row.original;
        // Phase 6.1 rule: intentionally hide vm.orgName from Fleet list rows
        return (
          <div className="min-w-0">
            <div className="truncate font-semibold text-foreground">{vm.name}</div>
            <div className="mt-0.5 flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
              <span className="max-w-[120px] truncate" title={vm.id}>
                {vm.id}
              </span>
              <CopyVMIdButton id={vm.id} />
              <span aria-hidden>·</span>
              <span className="truncate font-sans text-foreground/80">{vm.accountName}</span>
            </div>
          </div>
        );
      },
    },
    {
      id: 'state',
      accessorKey: 'state',
      enableSorting: true,
      sortFn: 'alphanumeric',
      meta: { label: 'State & Health' },
      header: ({ column }) => <DataTableColumnHeader column={column} title="State & Health" />,
      cell: ({ row }) => {
        const vm = row.original;
        return (
          <div>
            <div className="flex items-center gap-1.5">
              <VMStateBadge state={vm.state} />
              {vm.snapshotStale && (
                <Badge
                  variant="warning"
                  title={`Cached snapshot from ${formatRelativeTime(vm.snapshotAt)}`}
                  className="px-1.5 py-0 text-[10px]"
                >
                  stale
                </Badge>
              )}
            </div>
            <VMWarningBadges vm={vm} liveMetrics={vm.liveMetrics} />
          </div>
        );
      },
    },
    {
      id: 'spec',
      accessorFn: (vm) => vm.spec.vcpus,
      enableSorting: true,
      sortFn: 'basic',
      meta: { label: 'Spec & Uptime' },
      header: ({ column }) => <DataTableColumnHeader column={column} title="Spec & Uptime" />,
      cell: ({ row }) => {
        const vm = row.original;
        const diskSize = vm.storage?.sizeGiB ?? vm.spec.persistentDiskGiB ?? 0;
        return (
          <div className="font-mono text-xs">
            <div className="text-foreground">
              {vm.spec.vcpus}c / {formatMemMiB(vm.spec.memMiB)}
              {diskSize > 0 ? ` / ${diskSize}G` : ''}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
              {vm.state === 'running' ? (
                <span>Up {formatUptime(vm.runStartedAt)}</span>
              ) : (
                <span>{formatRelativeTime(vm.updatedAt || vm.createdAt)}</span>
              )}
              {vm.spec.gpus ? (
                <Badge variant="info" className="px-1.5 py-0 font-mono text-[10px]">
                  {vm.spec.gpus}x {vm.spec.gpuType || 'GPU'}
                </Badge>
              ) : null}
              {vm.portsCount > 0 && (
                <Badge
                  variant="info"
                  icon={<GlobeIcon aria-hidden />}
                  title={`${vm.portsCount} public port${vm.portsCount === 1 ? '' : 's'}`}
                  className="px-1.5 py-0 font-mono text-[10px]"
                >
                  {vm.portsCount}
                </Badge>
              )}
            </div>
          </div>
        );
      },
    },
    {
      id: 'telemetry',
      accessorFn: (vm) => vm.liveMetrics?.cpuUsedPct ?? -1,
      enableSorting: true,
      sortFn: 'basic',
      meta: { label: 'Live Telemetry', cellClassName: 'w-52 min-w-44' },
      header: ({ column }) => <DataTableColumnHeader column={column} title="Live Telemetry" />,
      cell: ({ row }) => {
        const vm = row.original;
        if (vm.state === 'running' && vm.liveMetrics) {
          return (
            <div className="space-y-1">
              <TelemetryMeter label="CPU" pct={vm.liveMetrics.cpuUsedPct} tone="info" />
              <TelemetryMeter label="RAM" pct={vm.liveMetrics.memUsedPct} tone="success" />
              {vm.liveMetrics.diskUsedPct !== undefined && (
                <TelemetryMeter label="DSK" pct={vm.liveMetrics.diskUsedPct} tone="primary" />
              )}
            </div>
          );
        }
        return (
          <span className="text-[11px] text-muted-foreground">
            {vm.state === 'running' ? 'Awaiting metrics…' : 'Idle'}
          </span>
        );
      },
    },
    {
      id: 'lifecycle',
      enableSorting: false,
      enableHiding: false,
      meta: {
        label: 'Lifecycle',
        headerClassName: 'text-right',
        cellClassName: 'text-right',
      },
      header: () => <div className="text-right">Lifecycle</div>,
      cell: ({ row }) => {
        const vm = row.original;
        const opKey = vmKey(vm.accountId, vm.id);
        return (
          <LifecycleControls
            accountId={vm.accountId}
            machineId={vm.id}
            machineName={vm.name}
            state={vm.state}
            canWrite={vm.canWrite}
            activeOperation={activeOps[opKey]}
          />
        );
      },
    },
  ];
}
