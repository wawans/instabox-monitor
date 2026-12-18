import {
  ArrowLeftIcon,
  ArrowsClockwiseIcon,
  TerminalWindowIcon,
} from '@phosphor-icons/react';
import { useIsFetching, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { LifecycleControls } from '@/components/app/LifecycleControls';
import { VMStateBadge, VMWarningBadges } from '@/components/app/StatusBadges';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import {
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  Breadcrumbs,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumbs';
import { Button } from '@/components/ui/button';
import { InlineCopyText } from '@/components/ui/inline-copy-text';
import { LayerCard } from '@/components/ui/layer-card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { VMDiskTab } from '@/features/vm-detail/VMDiskTab';
import { VMLogsTab } from '@/features/vm-detail/VMLogsTab';
import { VMMetricsTab } from '@/features/vm-detail/VMMetricsTab';
import { VMPortsTab } from '@/features/vm-detail/VMPortsTab';
import { VMProcessesTab } from '@/features/vm-detail/VMProcessesTab';
import { useActiveOps } from '@/hooks/useActiveOps';
import { useAppToast } from '@/hooks/useAppToast';
import { api, ApiError } from '@/lib/api';
import { formatMemMiB, formatUptime } from '@/lib/format';
import { queryKeys } from '@/lib/queryKeys';
import type { Operation } from '@/types/instabox';

type DetailTab = 'metrics' | 'disk' | 'processes' | 'logs' | 'ports';

export function VMDetailPage() {
  const { accountId = '', machineId = '' } = useParams();
  const queryClient = useQueryClient();
  const { getOperation } = useActiveOps();
  const toast = useAppToast();

  const [tab, setTab] = useState<DetailTab>('metrics');
  const [actionError, setActionError] = useState('');
  const [livePortCount, setLivePortCount] = useState<number | null>(null);

  const vmQuery = useQuery({
    queryKey: queryKeys.vm(accountId, machineId),
    queryFn: () => api.getVM(accountId, machineId),
    enabled: Boolean(accountId && machineId),
  });

  const activeOp = getOperation(accountId, machineId);
  const prevOpRef = useRef<{ id: string; state: Operation['state'] } | null>(null);
  const fetchingCount = useIsFetching({ queryKey: queryKeys.vm(accountId, machineId) });

  useEffect(() => {
    setLivePortCount(null);
    setActionError('');
    prevOpRef.current = null;
  }, [accountId, machineId]);

  useEffect(() => {
    if (!activeOp) {
      prevOpRef.current = null;
      return;
    }

    const prev = prevOpRef.current;
    const isTerminal = activeOp.state === 'succeeded' || activeOp.state === 'failed';
    const transitionedToTerminal =
      isTerminal && (!prev || prev.id !== activeOp.id || prev.state !== activeOp.state);

    if (transitionedToTerminal && accountId && machineId) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.vm(accountId, machineId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.vmLogs(accountId, machineId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.fleet });

      if (prev && (prev.state === 'queued' || prev.state === 'running')) {
        if (activeOp.state === 'succeeded') {
          toast.success(`Operation ${activeOp.type} succeeded`, vmQuery.data?.machine.name);
        } else {
          toast.error(
            `Operation ${activeOp.type} failed`,
            activeOp.error?.message ?? vmQuery.data?.machine.name,
          );
        }
      }
    }

    prevOpRef.current = { id: activeOp.id, state: activeOp.state };
  }, [activeOp, accountId, machineId, queryClient, toast, vmQuery.data?.machine.name]);

  const handleRefresh = async () => {
    if (!accountId || !machineId) return;
    setActionError('');
    try {
      await queryClient.invalidateQueries({ queryKey: queryKeys.vm(accountId, machineId) });
    } catch {
      toast.error('Failed to refresh sandbox');
    }
  };

  if (vmQuery.isPending) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-4 w-56" />
          <Skeleton className="h-8 w-24" />
        </div>
        <LayerCard className="p-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="space-y-2">
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-4 w-80" />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="h-8 w-28" />
              <Skeleton className="h-8 w-20" />
            </div>
          </div>
        </LayerCard>
        <Skeleton className="h-9 w-full max-w-xl" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }

  const vm = vmQuery.data?.machine;
  const account = vmQuery.data?.account;
  const initialPorts = vmQuery.data?.ports ?? [];

  if (!vm || !account) {
    const errorMessage =
      vmQuery.error instanceof ApiError
        ? vmQuery.error.message
        : vmQuery.error instanceof Error
          ? vmQuery.error.message
          : 'Sandbox not found';

    return (
      <div className="space-y-4">
        <Button
          variant="secondary"
          size="sm"
          icon={<ArrowLeftIcon aria-hidden />}
          render={<Link to="/" />}
        >
          Back to Fleet
        </Button>
        <Alert variant="destructive" title="Unable to load sandbox">
          {errorMessage}
        </Alert>
      </div>
    );
  }

  const portCount = livePortCount ?? initialPorts.length;
  const isOpInProgress = activeOp?.state === 'queued' || activeOp?.state === 'running';

  return (
    <div className="space-y-4">
      {/* Breadcrumbs & Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Breadcrumbs>
          <BreadcrumbList>
            <BreadcrumbItem>
              <Link
                to="/"
                className="inline-flex items-center gap-1 rounded-sm transition-colors outline-none hover:text-foreground focus-visible:ring-[1.5px] focus-visible:ring-ring/50"
              >
                Fleet
              </Link>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <span>{account.name}</span>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{vm.name}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumbs>

        <Button
          variant="secondary"
          size="sm"
          icon={
            <ArrowsClockwiseIcon
              className={fetchingCount > 0 ? 'animate-spin' : undefined}
              aria-hidden
            />
          }
          onClick={() => void handleRefresh()}
        >
          Refresh
        </Button>
      </div>

      {/* Summary LayerCard */}
      <LayerCard className="space-y-3 p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-semibold tracking-tight text-foreground">{vm.name}</h1>
              <VMStateBadge state={vm.state} />
              <Badge variant="secondary">{account.name}</Badge>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs text-muted-foreground tabular-nums">
              <InlineCopyText
                text={vm.id}
                copyLabel="Copy sandbox ID"
                className="[&_code]:text-xs [&_code]:text-muted-foreground"
              />
              <span aria-hidden>·</span>
              <span>{vm.spec.vcpus} vCPU</span>
              <span aria-hidden>·</span>
              <span>{formatMemMiB(vm.spec.memMiB)} RAM</span>
              {vm.storage?.sizeGiB ? (
                <>
                  <span aria-hidden>·</span>
                  <span>
                    {vm.storage.sizeGiB} GiB {vm.storage.mountPath || '/data'}
                  </span>
                </>
              ) : null}
              {vm.state === 'running' && (
                <>
                  <span aria-hidden>·</span>
                  <span>Uptime {formatUptime(vm.runStartedAt)}</span>
                </>
              )}
            </div>

            <VMWarningBadges vm={vm} />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {account.canWrite && (
              <Button
                variant="secondary"
                size="sm"
                icon={<TerminalWindowIcon aria-hidden />}
                title="Run shell command on this VM"
                render={
                  <Link to={`/commands?targets=${encodeURIComponent(`${account.id}:${vm.id}`)}`} />
                }
              >
                Run Command
              </Button>
            )}
            <LifecycleControls
              accountId={account.id}
              machineId={vm.id}
              machineName={vm.name}
              state={vm.state}
              canWrite={account.canWrite}
              activeOperation={activeOp}
              onOperationStarted={() => setActionError('')}
              onError={(msg) => setActionError(msg)}
            />
          </div>
        </div>

        {activeOp && (
          <Banner
            size="sm"
            variant={
              activeOp.state === 'failed'
                ? 'error'
                : activeOp.state === 'succeeded'
                  ? 'success'
                  : 'default'
            }
            icon={
              isOpInProgress ? (
                <ArrowsClockwiseIcon className="animate-spin" aria-hidden />
              ) : undefined
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
              <span>
                Operation {activeOp.type} ({activeOp.id}): <strong>{activeOp.state}</strong>
                {activeOp.phase ? ` — ${activeOp.phase}` : ''}
              </span>
              {activeOp.error?.message && <span>{activeOp.error.message}</span>}
            </div>
          </Banner>
        )}

        {actionError && <Alert variant="destructive">{actionError}</Alert>}
      </LayerCard>

      {/* Sub-navigation Tabs */}
      <Tabs value={tab} onValueChange={(next) => setTab(next as DetailTab)}>
        <TabsList variant="underline" className="w-full justify-start overflow-x-auto">
          <TabsTrigger value="metrics">Metrics</TabsTrigger>
          <TabsTrigger value="disk">Disk &amp; Storage</TabsTrigger>
          <TabsTrigger value="processes">Processes</TabsTrigger>
          <TabsTrigger value="logs">Console Logs &amp; Ops</TabsTrigger>
          <TabsTrigger value="ports">Ports &amp; Details ({portCount})</TabsTrigger>
        </TabsList>

        <TabsContent value="metrics">
          <VMMetricsTab accountId={accountId} machineId={machineId} />
        </TabsContent>

        <TabsContent value="disk">
          <VMDiskTab accountId={accountId} machineId={machineId} vm={vm} />
        </TabsContent>

        <TabsContent value="processes">
          <VMProcessesTab accountId={accountId} machineId={machineId} />
        </TabsContent>

        <TabsContent value="logs">
          <VMLogsTab accountId={accountId} machineId={machineId} />
        </TabsContent>

        <TabsContent value="ports">
          <VMPortsTab
            accountId={accountId}
            machineId={machineId}
            account={account}
            vm={vm}
            initialPorts={initialPorts}
            onPortsCountChange={setLivePortCount}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
