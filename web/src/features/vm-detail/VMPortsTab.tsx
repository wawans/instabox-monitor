import {
  GlobeIcon,
  KeyIcon,
  LockIcon,
  PencilSimpleIcon,
  PlugsIcon,
  PlusIcon,
  TrashIcon,
  WarningIcon,
} from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PortEndpoint } from '@/components/app/PortEndpoint';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Empty } from '@/components/ui/empty';
import { LayerCard } from '@/components/ui/layer-card';
import { Meter } from '@/components/ui/meter';
import { Skeleton } from '@/components/ui/skeleton';
import {
  PublishPortDialog,
  RotateTokenDialog,
  TokenRevealDialog,
  UnpublishPortDialog,
} from '@/features/ports/dialogs';
import type { PortActionTarget } from '@/features/ports/types';
import { useAppToast } from '@/hooks/useAppToast';
import { api, ApiError } from '@/lib/api';
import { formatBytes, formatRelativeTime } from '@/lib/format';
import { queryKeys } from '@/lib/queryKeys';
import type { Account, Machine, PublicPort } from '@/types/instabox';

const MAX_PORTS = 16;

export function VMPortsTab({
  accountId,
  machineId,
  account,
  vm,
  initialPorts,
  onPortsCountChange,
}: {
  accountId: string;
  machineId: string;
  account: Account;
  vm: Machine;
  initialPorts: PublicPort[];
  onPortsCountChange?: (count: number) => void;
}) {
  const queryClient = useQueryClient();
  const toast = useAppToast();

  const [publishOpen, setPublishOpen] = useState(false);
  const [editingPort, setEditingPort] = useState<PublicPort | null>(null);
  const [rotateTarget, setRotateTarget] = useState<PortActionTarget | null>(null);
  const [unpublishTarget, setUnpublishTarget] = useState<PortActionTarget | null>(null);
  const [revealedPort, setRevealedPort] = useState<PublicPort | null>(null);

  const portsQuery = useQuery({
    queryKey: queryKeys.vmPorts(accountId, machineId),
    queryFn: () => api.listMachinePorts(accountId, machineId),
    enabled: Boolean(accountId && machineId),
  });

  const ports = portsQuery.data?.ports ?? initialPorts;
  const portsEnabled = portsQuery.data?.enabled ?? null;

  useEffect(() => {
    if (portsQuery.data) {
      onPortsCountChange?.(portsQuery.data.ports.length);
    }
  }, [portsQuery.data, onPortsCountChange]);

  const refreshPorts = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.vmPorts(accountId, machineId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.vm(accountId, machineId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.ports }),
      queryClient.invalidateQueries({ queryKey: queryKeys.fleet }),
    ]);
  };

  const quotaVariant =
    ports.length >= MAX_PORTS ? 'destructive' : ports.length >= 12 ? 'warning' : 'primary';
  const hasDiagnostics = Boolean(vm.lastOom || vm.lastError || vm.abuseLock);

  return (
    <>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Exposed Ports */}
        <LayerCard>
          <LayerCard.Secondary className="flex-wrap justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xs font-semibold text-foreground">
                Exposed Ports ({ports.length} / {MAX_PORTS})
              </h2>
              <Link
                to={`/ports?account=${encodeURIComponent(accountId)}&vm=${encodeURIComponent(machineId)}`}
                className="text-xs font-medium text-primary hover:underline"
              >
                Manage in Ports →
              </Link>
            </div>

            <Button
              variant="primary"
              size="xs"
              icon={<PlusIcon aria-hidden />}
              disabled={!account.canWrite || ports.length >= MAX_PORTS}
              title={
                !account.canWrite
                  ? 'Account is disabled, read-only, or lacks machines:write scope'
                  : ports.length >= MAX_PORTS
                    ? 'Maximum 16 exposed ports reached'
                    : 'Publish a new port on this VM'
              }
              onClick={() => {
                setEditingPort(null);
                setPublishOpen(true);
              }}
            >
              Publish Port
            </Button>
          </LayerCard.Secondary>

          <LayerCard.Primary className="gap-3">
            <Meter
              value={Math.min(MAX_PORTS, ports.length)}
              min={0}
              max={MAX_PORTS}
              variant={quotaVariant}
              label="Port quota"
              customValue={`${ports.length} / ${MAX_PORTS}`}
            />

            {portsEnabled === false && (
              <Banner variant="alert" size="sm">
                Port publishing is not enabled for this sandbox plan.
              </Banner>
            )}

            {vm.state !== 'running' && ports.length > 0 && (
              <Banner variant="default" size="sm">
                Sandbox is {vm.state}; exposed endpoints return HTTP 503 until running.
              </Banner>
            )}

            {portsQuery.isError && ports.length === 0 && (
              <Alert variant="destructive" title="Failed to load ports">
                {portsQuery.error instanceof ApiError
                  ? portsQuery.error.message
                  : 'Unable to fetch exposed ports.'}
              </Alert>
            )}

            {portsQuery.isPending && initialPorts.length === 0 ? (
              <div className="space-y-2.5">
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-20 w-full" />
              </div>
            ) : ports.length === 0 ? (
              <Empty
                icon={<PlugsIcon aria-hidden />}
                title="No exposed ports"
                description="No public or private ports exposed on this sandbox."
              />
            ) : (
              <div className="space-y-2.5">
                {ports.map((p) => (
                  <div
                    key={`${p.id}-${p.port}`}
                    className="space-y-2 rounded-lg bg-elevated p-3 ring-1 ring-border"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
                        <span className="font-semibold text-foreground">:{p.port}</span>
                        {p.name && (
                          <span className="font-sans font-medium text-foreground">{p.name}</span>
                        )}
                        <Badge variant="secondary" className="font-mono text-[10px] uppercase">
                          {p.protocol}
                        </Badge>
                        <Badge
                          variant={p.access === 'public' ? 'success' : 'warning'}
                          icon={
                            p.access === 'private' ? (
                              <LockIcon aria-hidden />
                            ) : (
                              <GlobeIcon aria-hidden />
                            )
                          }
                          className="text-[10px] uppercase"
                        >
                          {p.access}
                        </Badge>
                        {p.createdAt && (
                          <span
                            className="font-sans text-[11px] text-muted-foreground"
                            title={p.createdAt}
                          >
                            {formatRelativeTime(p.createdAt)}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <Button
                          variant="secondary"
                          size="xs"
                          disabled={!account.canWrite}
                          icon={<PencilSimpleIcon aria-hidden />}
                          title={account.canWrite ? 'Edit name or access' : 'Read-only account'}
                          onClick={() => {
                            setEditingPort(p);
                            setPublishOpen(true);
                          }}
                        >
                          Edit
                        </Button>
                        {p.access === 'private' && (
                          <Button
                            variant="secondary"
                            size="xs"
                            disabled={!account.canWrite}
                            icon={<KeyIcon aria-hidden />}
                            title={account.canWrite ? 'Rotate private token' : 'Read-only account'}
                            onClick={() =>
                              setRotateTarget({
                                accountId,
                                machineId,
                                machineName: vm.name,
                                port: p,
                              })
                            }
                          >
                            Rotate
                          </Button>
                        )}
                        <Button
                          variant="secondary-destructive"
                          size="xs"
                          shape="square"
                          disabled={!account.canWrite}
                          aria-label={`Unpublish port ${p.port}`}
                          title={account.canWrite ? 'Unpublish port' : 'Read-only account'}
                          onClick={() =>
                            setUnpublishTarget({
                              accountId,
                              machineId,
                              machineName: vm.name,
                              port: p,
                            })
                          }
                        >
                          <TrashIcon aria-hidden />
                        </Button>
                      </div>
                    </div>

                    <PortEndpoint port={p} compact />
                  </div>
                ))}
              </div>
            )}
          </LayerCard.Primary>
        </LayerCard>

        {/* Right Column: Sandbox Metadata & Diagnostics */}
        <div className="space-y-4">
          <LayerCard>
            <LayerCard.Secondary>
              <h2 className="text-xs font-semibold text-foreground">
                Sandbox Metadata &amp; Runtime
              </h2>
            </LayerCard.Secondary>

            <LayerCard.Primary className="gap-4">
              <dl className="grid grid-cols-2 gap-y-2 font-mono text-xs">
                <dt className="text-muted-foreground">Template</dt>
                <dd className="text-foreground">
                  {vm.template?.id || '—'} {vm.template?.version || ''}
                </dd>
                <dt className="text-muted-foreground">Kernel</dt>
                <dd className="text-foreground">{vm.template?.kernel || '—'}</dd>
                <dt className="text-muted-foreground">Auto-Suspend</dt>
                <dd className="text-foreground">
                  {vm.autoSuspendAfterSeconds ? `${vm.autoSuspendAfterSeconds}s` : 'Disabled'}
                </dd>
                <dt className="text-muted-foreground">Created</dt>
                <dd className="text-foreground" title={vm.createdAt}>
                  {formatRelativeTime(vm.createdAt)}
                </dd>
                <dt className="text-muted-foreground">Host Reachable</dt>
                <dd className="text-foreground">{vm.runtime?.hostUnreachable ? 'No' : 'Yes'}</dd>
                <dt className="text-muted-foreground">Processes Preserved</dt>
                <dd className="text-foreground">
                  {vm.runtime?.processesPreserved ? 'Yes' : 'No'}
                </dd>
              </dl>

              {vm.metadata && Object.keys(vm.metadata).length > 0 && (
                <div className="border-t border-border pt-3">
                  <div className="mb-2 text-xs font-medium text-muted-foreground">Labels</div>
                  <div className="flex flex-wrap gap-1.5">
                    {Object.entries(vm.metadata).map(([k, v]) => (
                      <Badge key={k} variant="secondary" className="font-mono text-[11px]">
                        {k}={v}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </LayerCard.Primary>
          </LayerCard>

          {hasDiagnostics && (
            <LayerCard>
              <LayerCard.Secondary>
                <h2 className="flex items-center gap-1.5 text-xs font-semibold text-destructive-tint-foreground">
                  <WarningIcon className="size-4" aria-hidden />
                  Diagnostics
                </h2>
              </LayerCard.Secondary>

              <LayerCard.Primary className="gap-2.5">
                {vm.lastOom && (
                  <Alert variant="destructive" title="Last OOM Kill">
                    <span className="font-mono text-xs">
                      <strong>{vm.lastOom.process}</strong> (PID {vm.lastOom.pid}) at{' '}
                      {formatRelativeTime(vm.lastOom.at)} ({formatBytes(vm.lastOom.rssBytes)} RSS)
                    </span>
                  </Alert>
                )}
                {vm.lastError && (
                  <Alert variant="destructive" title={`Last Error (${vm.lastError.code})`}>
                    <span className="font-mono text-xs">{vm.lastError.message}</span>
                  </Alert>
                )}
                {vm.abuseLock && (
                  <Alert
                    variant="destructive"
                    title={`Abuse Lock${vm.abuseLock.kind ? ` (${vm.abuseLock.kind})` : ''}`}
                  >
                    <span className="font-mono text-xs">
                      {vm.abuseLock.explanation || vm.abuseLock.what || 'Sandbox locked'}
                    </span>
                  </Alert>
                )}
              </LayerCard.Primary>
            </LayerCard>
          )}
        </div>
      </div>

      <PublishPortDialog
        isOpen={publishOpen}
        onClose={() => {
          setPublishOpen(false);
          setEditingPort(null);
        }}
        fixedTarget={{
          accountId,
          accountName: account.name || accountId,
          machineId,
          machineName: vm.name,
          machineState: vm.state,
          portsCount: ports.length,
          canWrite: Boolean(account.canWrite),
        }}
        editingPort={editingPort}
        existingPorts={ports}
        onSwitchToEdit={(existing) => setEditingPort(existing)}
        onPublished={(result) => {
          toast.success(
            editingPort
              ? `Updated port :${result.port} (${result.access}).`
              : `Published port :${result.port} (${result.protocol.toUpperCase()}, ${result.access}).`,
          );
          void refreshPorts();
        }}
      />

      <RotateTokenDialog
        target={rotateTarget}
        onClose={() => setRotateTarget(null)}
        onRotated={(updated) => {
          setRotateTarget(null);
          setRevealedPort(updated);
          toast.success(`Rotated private token for port :${updated.port}.`);
          void refreshPorts();
        }}
      />

      <UnpublishPortDialog
        target={unpublishTarget}
        onClose={() => setUnpublishTarget(null)}
        onUnpublished={() => {
          const removedPort = unpublishTarget?.port.port;
          setUnpublishTarget(null);
          toast.success(
            removedPort !== undefined ? `Unpublished port :${removedPort}.` : 'Unpublished port.',
          );
          void refreshPorts();
        }}
      />

      <TokenRevealDialog
        port={revealedPort}
        machineName={vm.name}
        onClose={() => setRevealedPort(null)}
      />
    </>
  );
}
