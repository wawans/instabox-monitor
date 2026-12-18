import {
  GlobeIcon,
  KeyIcon,
  LightningIcon,
  LockIcon,
  PencilSimpleIcon,
  PlayIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { Link } from 'react-router-dom';
import { PortEndpoint } from '@/components/app/PortEndpoint';
import { VMStateBadge } from '@/components/app/StatusBadges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { type DataTableColumnDef, DataTableColumnHeader } from '@/components/ui/data-table';
import { formatRelativeTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { vmKey } from '@/lib/validators';
import type { Operation, PublicPort } from '@/types/instabox';

export function QuickWakeButton({
  accountId,
  machineId,
  machineName,
  machineState,
  canWrite = true,
  activeOp,
  isWaking = false,
  onWake,
}: {
  accountId?: string;
  machineId?: string;
  machineName?: string;
  machineState?: string;
  canWrite?: boolean;
  activeOp?: Operation;
  isWaking?: boolean;
  onWake: (accountId: string, machineId: string, machineName: string, machineState: string) => void;
}) {
  if (!accountId || !machineId) return null;
  if (machineState !== 'stopped' && machineState !== 'suspended') return null;

  const isBusy = isWaking || activeOp?.state === 'queued' || activeOp?.state === 'running';
  const isSuspended = machineState === 'suspended';

  return (
    <Button
      type="button"
      variant={isSuspended ? 'info' : 'success'}
      size="xs"
      disabled={!canWrite || isBusy}
      loading={isBusy}
      icon={isSuspended ? <LightningIcon aria-hidden /> : <PlayIcon aria-hidden />}
      title={
        !canWrite
          ? 'Account is read-only or lacks machines:write scope'
          : isSuspended
            ? 'Wake suspended sandbox'
            : 'Start stopped sandbox'
      }
      onClick={() => onWake(accountId, machineId, machineName || machineId, machineState)}
    >
      {isBusy ? activeOp?.phase || 'Waking…' : isSuspended ? 'Wake VM' : 'Start VM'}
    </Button>
  );
}

export function PortAccessBadge({ access }: { access: PublicPort['access'] }) {
  return (
    <Badge
      variant={access === 'private' ? 'warning' : 'success'}
      icon={access === 'private' ? <LockIcon aria-hidden /> : <GlobeIcon aria-hidden />}
      className="uppercase"
    >
      {access}
    </Badge>
  );
}

export function PortRowActions({
  port,
  compact = false,
  iconOnly = false,
  onEdit,
  onRotate,
  onUnpublish,
}: {
  port: PublicPort;
  compact?: boolean;
  iconOnly?: boolean;
  onEdit: (port: PublicPort) => void;
  onRotate: (port: PublicPort) => void;
  onUnpublish: (port: PublicPort) => void;
}) {
  const canWrite = port.canWrite !== false;
  const disabledTitle = canWrite ? undefined : 'Account is read-only or lacks machines:write scope';
  const size = compact ? 'sm' : 'xs';
  const btnCls = compact ? 'flex-1' : undefined;

  if (iconOnly) {
    return (
      <div className="flex items-center justify-end gap-1">
        <Button
          type="button"
          variant="secondary"
          size="xs"
          shape="square"
          disabled={!canWrite}
          aria-label="Edit"
          title={disabledTitle || 'Edit name or access'}
          onClick={() => onEdit(port)}
        >
          <PencilSimpleIcon aria-hidden />
        </Button>

        {port.access === 'private' && (
          <Button
            type="button"
            variant="secondary"
            size="xs"
            shape="square"
            className="text-warning-tint-foreground"
            disabled={!canWrite}
            aria-label="Rotate"
            title={disabledTitle || 'Rotate private access token'}
            onClick={() => onRotate(port)}
          >
            <KeyIcon aria-hidden />
          </Button>
        )}

        <Button
          type="button"
          variant="secondary-destructive"
          size="xs"
          shape="square"
          disabled={!canWrite}
          aria-label="Unpublish"
          title={disabledTitle || 'Unpublish port'}
          onClick={() => onUnpublish(port)}
        >
          <TrashIcon aria-hidden />
        </Button>
      </div>
    );
  }

  return (
    <div className={cn('flex items-center gap-1.5', compact ? 'w-full' : 'justify-end')}>
      <Button
        type="button"
        variant="secondary"
        size={size}
        className={btnCls}
        disabled={!canWrite}
        title={disabledTitle || 'Edit name or access'}
        icon={<PencilSimpleIcon aria-hidden />}
        onClick={() => onEdit(port)}
      >
        Edit
      </Button>

      {port.access === 'private' && (
        <Button
          type="button"
          variant="secondary"
          size={size}
          className={cn(btnCls, 'text-warning-tint-foreground')}
          disabled={!canWrite}
          title={disabledTitle || 'Rotate private access token'}
          icon={<KeyIcon aria-hidden />}
          onClick={() => onRotate(port)}
        >
          Rotate
        </Button>
      )}

      <Button
        type="button"
        variant="secondary-destructive"
        size={size}
        className={btnCls}
        disabled={!canWrite}
        title={disabledTitle || 'Unpublish port'}
        icon={<TrashIcon aria-hidden />}
        onClick={() => onUnpublish(port)}
      >
        Unpublish
      </Button>
    </div>
  );
}

export interface CreatePortsColumnsOptions {
  activeOps: Record<string, Operation>;
  wakingKey: string | null;
  onWake: (accountId: string, machineId: string, machineName: string, machineState: string) => void;
  onEdit: (port: PublicPort) => void;
  onRotate: (port: PublicPort) => void;
  onUnpublish: (port: PublicPort) => void;
}

export function createPortsColumns({
  activeOps,
  wakingKey,
  onWake,
  onEdit,
  onRotate,
  onUnpublish,
}: CreatePortsColumnsOptions): ReadonlyArray<DataTableColumnDef<PublicPort>> {
  return [
    {
      id: 'account',
      accessorFn: (p) => (p.accountName || p.accountId || '').toLowerCase(),
      meta: { label: 'Account / Org' },
      header: ({ column }) => <DataTableColumnHeader column={column} title="Account / Org" />,
      cell: ({ row }) => {
        const p = row.original;
        return (
          <div className="max-w-[130px] min-w-0">
            <div className="truncate font-medium text-foreground">{p.accountName || p.accountId}</div>
            {p.orgName && <div className="truncate text-xs text-muted-foreground">{p.orgName}</div>}
          </div>
        );
      },
    },
    {
      id: 'vm',
      accessorFn: (p) => (p.machineName || p.machineId).toLowerCase(),
      meta: { label: 'VM & State' },
      header: ({ column }) => <DataTableColumnHeader column={column} title="VM & State" />,
      cell: ({ row }) => {
        const p = row.original;
        return (
          <div className="max-w-[145px] min-w-0 space-y-1">
            <Link
              to={`/accounts/${p.accountId}/vms/${p.machineId}`}
              className="block truncate font-mono text-xs font-medium text-primary hover:underline"
              title={p.machineName || p.machineId}
            >
              {p.machineName || p.machineId}
            </Link>
            {p.machineState && (
              <div>
                <VMStateBadge state={p.machineState} />
              </div>
            )}
          </div>
        );
      },
    },
    {
      id: 'port',
      accessorKey: 'port',
      meta: { label: 'Port & Name' },
      header: ({ column }) => <DataTableColumnHeader column={column} title="Port & Name" />,
      cell: ({ row }) => {
        const p = row.original;
        return (
          <div className="max-w-[120px] min-w-0">
            <div className="font-mono font-semibold text-foreground">:{p.port}</div>
            {p.name && <div className="truncate text-xs text-muted-foreground">{p.name}</div>}
          </div>
        );
      },
    },
    {
      id: 'protocol',
      accessorFn: (p) => p.protocol.toLowerCase(),
      meta: { label: 'Proto' },
      header: ({ column }) => <DataTableColumnHeader column={column} title="Proto" />,
      cell: ({ row }) => (
        <Badge variant="neutral" className="font-mono uppercase">
          {row.original.protocol}
        </Badge>
      ),
    },
    {
      id: 'access',
      accessorKey: 'access',
      meta: { label: 'Access' },
      header: ({ column }) => <DataTableColumnHeader column={column} title="Access" />,
      cell: ({ row }) => <PortAccessBadge access={row.original.access} />,
    },
    {
      id: 'created',
      accessorFn: (p) => (p.createdAt ? Date.parse(p.createdAt) : 0),
      meta: { label: 'Created' },
      header: ({ column }) => <DataTableColumnHeader column={column} title="Created" />,
      cell: ({ row }) => {
        const p = row.original;
        return (
          <span
            className="font-mono text-xs whitespace-nowrap text-muted-foreground"
            title={p.createdAt || undefined}
          >
            {p.createdAt ? formatRelativeTime(p.createdAt) : '—'}
          </span>
        );
      },
    },
    {
      id: 'endpoint',
      enableSorting: false,
      meta: { label: 'Endpoint' },
      header: 'Endpoint',
      cell: ({ row }) => {
        const p = row.original;
        const key = p.accountId ? vmKey(p.accountId, p.machineId) : '';
        return (
          <PortEndpoint
            port={p}
            compact
            offlineAction={
              <QuickWakeButton
                accountId={p.accountId}
                machineId={p.machineId}
                machineName={p.machineName}
                machineState={p.machineState}
                canWrite={p.canWrite !== false}
                activeOp={key ? activeOps[key] : undefined}
                isWaking={Boolean(key && wakingKey === key)}
                onWake={onWake}
              />
            }
          />
        );
      },
    },
    {
      id: 'actions',
      enableSorting: false,
      meta: {
        label: 'Actions',
        headerClassName: 'text-right',
        cellClassName: 'text-right',
      },
      header: 'Actions',
      cell: ({ row }) => (
        <PortRowActions
          port={row.original}
          iconOnly
          onEdit={onEdit}
          onRotate={onRotate}
          onUnpublish={onUnpublish}
        />
      ),
    },
  ];
}
