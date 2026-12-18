import {
  ArrowsClockwiseIcon,
  CpuIcon,
  HardDrivesIcon,
  LightningIcon,
  PlusIcon,
  ShieldWarningIcon,
  TerminalWindowIcon,
  WarningIcon,
  XIcon,
} from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { Empty } from '@/components/ui/empty';
import {
  PageHeader,
  PageHeaderActions,
  PageHeaderDescription,
  PageHeaderHeading,
  PageHeaderRow,
  PageHeaderTitle,
} from '@/components/ui/page-header';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  StatCard,
  StatCardDescription,
  StatCardHeader,
  StatCardLabel,
  StatCardValue,
} from '@/components/ui/stat-card';
import { createFleetColumns } from '@/features/fleet/FleetColumns';
import { FleetMobileList } from '@/features/fleet/FleetMobileList';
import { computeWakeCandidates, WakeAllDialog } from '@/features/fleet/WakeAllDialog';
import { useActiveOps } from '@/hooks/useActiveOps';
import { useAppToast } from '@/hooks/useAppToast';
import { api, ApiError } from '@/lib/api';
import { formatMemMiB, formatRelativeTime } from '@/lib/format';
import { queryKeys } from '@/lib/queryKeys';
import { cn } from '@/lib/utils';
import { vmKey } from '@/lib/validators';
import type { FleetMachine, WakeAllResponse } from '@/types/instabox';

const STATE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'all', label: 'All States' },
  { value: 'running', label: 'Running' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'stopped', label: 'Stopped' },
  { value: 'transitioning', label: 'Transitioning' },
  { value: 'error', label: 'Error' },
];

const STATE_LABEL_MAP = new Map(STATE_OPTIONS.map((opt) => [opt.value, opt.label]));

interface WakeScopeState {
  mode: 'filtered' | 'selected';
  selectedMachines: FleetMachine[];
  clearSelection?: () => void;
}

export function FleetPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { activeOps } = useActiveOps();
  const toast = useAppToast();

  const {
    data: fleet,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: queryKeys.fleet,
    queryFn: api.getFleet,
  });

  const selectedAccount = searchParams.get('account') ?? '';
  const selectedOrg = searchParams.get('org') ?? '';
  const selectedState = searchParams.get('state') ?? '';
  const searchParam = searchParams.get('q') ?? '';
  const [search, setSearch] = useState(searchParam);

  useEffect(() => {
    setSearch(searchParam);
  }, [searchParam]);

  const [syncing, setSyncing] = useState(false);
  const [wakeModalOpen, setWakeModalOpen] = useState(false);
  const [wakeScope, setWakeScope] = useState<WakeScopeState>({
    mode: 'filtered',
    selectedMachines: [],
  });
  const [wakingAll, setWakingAll] = useState(false);
  const [wakeResult, setWakeResult] = useState<WakeAllResponse | null>(null);

  const updateParam = useCallback(
    (key: string, value: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (value) next.set(key, value);
          else next.delete(key);
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const handleSearchChange = useCallback(
    (value: string) => {
      setSearch(value);
      updateParam('q', value);
    },
    [updateParam],
  );

  const resetToolbarFilters = useCallback(() => {
    setSearch('');
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('org');
        next.delete('state');
        next.delete('q');
        return next;
      },
      { replace: true },
    );
  }, [setSearchParams]);

  const accounts = fleet?.accounts ?? [];
  const allMachines = fleet?.machines ?? [];
  const summary = fleet?.summary;

  const accountCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of allMachines) {
      map.set(m.accountId, (map.get(m.accountId) ?? 0) + 1);
    }
    return map;
  }, [allMachines]);

  const orgOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of allMachines) {
      if (selectedAccount && m.accountId !== selectedAccount) continue;
      if (m.orgId) map.set(m.orgId, m.orgName || m.orgId);
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [allMachines, selectedAccount]);

  const orgLabelMap = useMemo(() => new Map(orgOptions), [orgOptions]);

  const filteredMachines = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allMachines
      .filter((m) => {
        if (selectedAccount && m.accountId !== selectedAccount) return false;
        if (selectedOrg && m.orgId !== selectedOrg) return false;
        if (selectedState) {
          if (selectedState === 'transitioning') {
            if (['running', 'suspended', 'stopped', 'error'].includes(m.state)) return false;
          } else if (m.state !== selectedState) {
            return false;
          }
        }
        if (q) {
          const hay = [
            m.name,
            m.id,
            m.accountName,
            m.orgName,
            m.template?.id ?? '',
            ...Object.entries(m.metadata ?? {}).map(([k, v]) => `${k}=${v}`),
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [allMachines, selectedAccount, selectedOrg, selectedState, search]);

  const filteredWakeCandidates = useMemo(
    () => computeWakeCandidates(filteredMachines),
    [filteredMachines],
  );

  const activeWakeCandidates = useMemo(
    () =>
      wakeScope.mode === 'selected'
        ? computeWakeCandidates(wakeScope.selectedMachines)
        : filteredWakeCandidates,
    [wakeScope, filteredWakeCandidates],
  );

  const runCommandHref = useMemo(() => {
    const writable = filteredMachines.filter((m) => m.canWrite);
    if (writable.length === 0) return '/commands';
    const targets = writable.map((m) => vmKey(m.accountId, m.id)).join(',');
    return `/commands?targets=${encodeURIComponent(targets)}`;
  }, [filteredMachines]);

  const activeAccountObj = accounts.find((a) => a.id === selectedAccount);
  const filteredWakeScopeLabel = activeAccountObj
    ? `in ${activeAccountObj.name}`
    : 'All Filtered VMs';

  const dialogScopeLabel =
    wakeScope.mode === 'selected'
      ? `${wakeScope.selectedMachines.length} Selected VM${wakeScope.selectedMachines.length === 1 ? '' : 's'}`
      : filteredWakeScopeLabel;

  const dialogScopeDescription =
    wakeScope.mode === 'selected'
      ? 'Targets your selected sandboxes; running VMs and read-only accounts are skipped.'
      : 'Follows your active Fleet filters; running VMs and read-only accounts are skipped.';

  const openFilteredWakeDialog = () => {
    setWakeResult(null);
    setWakeScope({ mode: 'filtered', selectedMachines: [] });
    setWakeModalOpen(true);
  };

  const openSelectedWakeDialog = useCallback(
    (selectedRows: FleetMachine[], clearSelection: () => void) => {
      setWakeResult(null);
      setWakeScope({
        mode: 'selected',
        selectedMachines: selectedRows,
        clearSelection,
      });
      setWakeModalOpen(true);
    },
    [],
  );

  const handleSyncAll = async () => {
    setSyncing(true);
    try {
      await api.syncAll();
      await queryClient.invalidateQueries({ queryKey: queryKeys.fleet });
      toast.success('Sync triggered', 'Triggered immediate sync for all enabled accounts.');
    } catch (err) {
      toast.error('Sync failed', err instanceof ApiError ? err.message : 'Unable to sync fleet.');
    } finally {
      setSyncing(false);
    }
  };

  const handleConfirmWakeAll = async () => {
    setWakingAll(true);
    try {
      const payload =
        wakeScope.mode === 'selected'
          ? {
              accountId: selectedAccount || undefined,
              machineIds: wakeScope.selectedMachines.map((m) => m.id),
            }
          : {
              accountId: selectedAccount || undefined,
              orgId: selectedOrg || undefined,
              search: search.trim() || undefined,
              machineIds: filteredMachines.map((m) => m.id),
            };

      const res = await api.wakeAll(payload);
      setWakeResult(res);
      await queryClient.invalidateQueries({ queryKey: queryKeys.fleet });

      if (wakeScope.mode === 'selected') {
        wakeScope.clearSelection?.();
      }

      if (res.failed > 0) {
        toast.warning(
          'Wake completed with errors',
          `${res.triggered} triggered, ${res.skipped} skipped, ${res.failed} failed.`,
        );
      } else {
        toast.success(
          'Wake requested',
          `${res.triggered} sandbox${res.triggered === 1 ? '' : 'es'} waking (${res.skipped} skipped).`,
        );
      }
    } catch (err) {
      toast.error(
        'Wake All failed',
        err instanceof ApiError ? err.message : 'Unable to wake sandboxes.',
      );
      setWakeModalOpen(false);
    } finally {
      setWakingAll(false);
    }
  };

  const columns = useMemo(() => createFleetColumns({ activeOps }), [activeOps]);

  const hasExternalFilters = Boolean(selectedOrg || selectedState);
  const hasAnyMobileFilters = Boolean(search || selectedOrg || selectedState);

  const subtitle = fleet
    ? `Polling every ${fleet.pollIntervalSeconds}s · Updated ${formatRelativeTime(fleet.generatedAt)}`
    : 'Multi-account InstaBox sandbox inventory and live telemetry';

  return (
    <div className="space-y-4">
      <PageHeader>
        <PageHeaderRow>
          <PageHeaderHeading>
            <PageHeaderTitle>Fleet Overview</PageHeaderTitle>
            <PageHeaderDescription>{subtitle}</PageHeaderDescription>
          </PageHeaderHeading>

          <PageHeaderActions>
            <Button
              variant="secondary"
              size="sm"
              icon={<TerminalWindowIcon aria-hidden />}
              render={<Link to={runCommandHref} />}
              title="Open Shell Commands with current writable VMs pre-selected"
            >
              Run Command
            </Button>

            <Button
              variant="success"
              size="sm"
              icon={<LightningIcon aria-hidden />}
              disabled={filteredWakeCandidates.writable.length === 0}
              onClick={openFilteredWakeDialog}
              title={
                filteredWakeCandidates.writable.length > 0
                  ? `Start ${filteredWakeCandidates.stoppedCount} stopped & resume ${filteredWakeCandidates.suspendedCount} suspended VMs (${filteredWakeScopeLabel})`
                  : 'No stopped or suspended writable VMs in current filter'
              }
            >
              Wake All ({filteredWakeCandidates.writable.length})
            </Button>

            <Button
              variant="secondary"
              size="sm"
              loading={syncing}
              icon={<ArrowsClockwiseIcon aria-hidden />}
              onClick={() => void handleSyncAll()}
            >
              Sync
            </Button>
          </PageHeaderActions>
        </PageHeaderRow>
      </PageHeader>

      {/* KPI Summary Strip */}
      {isLoading && !fleet ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <StatCard key={idx} density="compact">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="mt-1 h-7 w-20" />
              <Skeleton className="mt-1 h-3 w-36" />
            </StatCard>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard density="compact">
            <StatCardHeader>
              <StatCardLabel>Running VMs</StatCardLabel>
              <span className="text-success">
                <HardDrivesIcon className="size-4" aria-hidden />
              </span>
            </StatCardHeader>
            <StatCardValue className="flex items-baseline gap-1.5 font-mono">
              <span>{summary?.runningVMs ?? 0}</span>
              <span className="text-sm font-normal text-muted-foreground">
                / {summary?.totalVMs ?? 0}
              </span>
            </StatCardValue>
            <StatCardDescription>
              {summary?.suspendedVMs ?? 0} suspended · {summary?.stoppedVMs ?? 0} stopped
            </StatCardDescription>
          </StatCard>

          <StatCard density="compact">
            <StatCardHeader>
              <StatCardLabel>Active Accounts</StatCardLabel>
              <span
                className={(summary?.degradedAccounts ?? 0) > 0 ? 'text-destructive' : 'text-info'}
              >
                <ShieldWarningIcon className="size-4" aria-hidden />
              </span>
            </StatCardHeader>
            <StatCardValue className="flex items-baseline gap-1.5 font-mono">
              <span>{summary?.healthyAccounts ?? 0}</span>
              <span className="text-sm font-normal text-muted-foreground">
                / {summary?.totalAccounts ?? 0}
              </span>
            </StatCardValue>
            <StatCardDescription>
              {(summary?.autoDisabledAccounts ?? 0) > 0 ? (
                <span className="text-destructive-tint-foreground">
                  {summary?.autoDisabledAccounts} auto-disabled (401)
                </span>
              ) : (summary?.keyErrorAccounts ?? 0) > 0 ? (
                <span className="text-warning-tint-foreground">
                  {summary?.keyErrorAccounts} key error
                </span>
              ) : (
                'All enabled accounts healthy'
              )}
            </StatCardDescription>
          </StatCard>

          <StatCard density="compact">
            <StatCardHeader>
              <StatCardLabel>Active Compute</StatCardLabel>
              <span className="text-info">
                <CpuIcon className="size-4" aria-hidden />
              </span>
            </StatCardHeader>
            <StatCardValue className="font-mono">{summary?.runningVCPUs ?? 0} vCPU</StatCardValue>
            <StatCardDescription className="font-mono">
              {formatMemMiB(summary?.runningMemMiB ?? 0)} RAM · {summary?.totalDiskGiB ?? 0} GiB Disk
            </StatCardDescription>
          </StatCard>

          <StatCard density="compact">
            <StatCardHeader>
              <StatCardLabel>Active Alerts</StatCardLabel>
              <span
                className={
                  (summary?.alertCount ?? 0) > 0 ? 'text-warning' : 'text-muted-foreground'
                }
              >
                <WarningIcon className="size-4" aria-hidden />
              </span>
            </StatCardHeader>
            <StatCardValue
              className={cn(
                'font-mono',
                (summary?.alertCount ?? 0) > 0 && 'text-warning-tint-foreground',
              )}
            >
              {summary?.alertCount ?? 0}
            </StatCardValue>
            <StatCardDescription>
              {summary?.diskAlertCount ?? 0} disk · {summary?.oomAlertCount ?? 0} OOM ·{' '}
              {summary?.lockAlertCount ?? 0} lock
            </StatCardDescription>
          </StatCard>
        </div>
      )}

      {/* Account Quick-Filter Chips */}
      {accounts.length > 0 && (
        <div
          role="group"
          aria-label="Filter by account"
          className="flex flex-wrap items-center gap-1.5"
        >
          <Button
            size="xs"
            variant={selectedAccount === '' ? 'primary' : 'secondary'}
            aria-pressed={selectedAccount === ''}
            onClick={() => updateParam('account', '')}
            className="h-7 gap-1.5 rounded-full pl-3 pr-1.5 leading-none"
          >
            <span className="leading-none">All Accounts</span>
            <span
              className={cn(
                'inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1.5 text-[11px] font-medium leading-none tabular-nums',
                selectedAccount === ''
                  ? 'bg-primary-foreground/20 text-primary-foreground'
                  : 'bg-muted text-muted-foreground',
              )}
            >
              {allMachines.length}
            </span>
          </Button>

          {accounts.map((acc) => {
            const count = accountCounts.get(acc.id) ?? 0;
            const active = selectedAccount === acc.id;
            const dotClass =
              acc.lastSyncStatus === 'ok' && acc.enabled
                ? 'bg-success'
                : acc.lastSyncStatus === 'key_error' || acc.lastSyncStatus === 'rate_limited'
                  ? 'bg-warning'
                  : !acc.enabled ||
                      acc.lastSyncStatus === 'auto_disabled' ||
                      acc.lastSyncStatus === 'auth_error'
                    ? 'bg-destructive'
                    : 'bg-info';

            return (
              <Button
                key={acc.id}
                size="xs"
                variant={active ? 'primary' : 'secondary'}
                aria-pressed={active}
                onClick={() => updateParam('account', active ? '' : acc.id)}
                className="h-7 gap-1.5 rounded-full pl-2.5 pr-1.5 leading-none"
              >
                <span
                  aria-hidden
                  className={cn(
                    'size-2 shrink-0 rounded-full',
                    dotClass,
                    active && 'ring-1 ring-primary-foreground/60',
                  )}
                />
                <span className="leading-none">{acc.name}</span>
                <span
                  className={cn(
                    'inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1.5 text-[11px] font-medium leading-none tabular-nums',
                    active
                      ? 'bg-primary-foreground/20 text-primary-foreground'
                      : 'bg-muted text-muted-foreground',
                  )}
                >
                  {count}
                </span>
                {acc.lastSyncStatus === 'auto_disabled' && (
                  <Badge
                    variant={active ? 'destructive' : 'danger'}
                    className="h-[18px] rounded-full px-1.5 py-0 text-[10px] leading-none"
                  >
                    401 Off
                  </Badge>
                )}
                {acc.lastSyncStatus === 'key_error' && (
                  <Badge
                    variant="warning"
                    className={cn(
                      'h-[18px] rounded-full px-1.5 py-0 text-[10px] leading-none',
                      active && 'bg-warning text-warning-foreground',
                    )}
                  >
                    Key Err
                  </Badge>
                )}
                {acc.readOnly && (
                  <Badge
                    variant={active ? 'default' : 'neutral'}
                    className={cn(
                      'h-[18px] rounded-full px-1.5 py-0 text-[10px] leading-none',
                      active && 'bg-primary-foreground/20 text-primary-foreground',
                    )}
                  >
                    RO
                  </Badge>
                )}
              </Button>
            );
          })}
        </div>
      )}

      {/* Error State */}
      {isError && !fleet && (
        <Empty
          icon={<WarningIcon aria-hidden />}
          title="Unable to load fleet"
          description={
            error instanceof ApiError
              ? error.message
              : 'Could not reach the monitor API. Check connectivity and try again.'
          }
        >
          <Button variant="secondary" size="sm" onClick={() => void refetch()}>
            Retry
          </Button>
        </Empty>
      )}

      {/* Loading Table Skeleton */}
      {isLoading && !fleet && (
        <div className="space-y-2 rounded-lg bg-card p-4 ring-1 ring-border">
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-8 w-24" />
          </div>
          {Array.from({ length: 4 }).map((_, idx) => (
            <Skeleton key={idx} className="h-12 w-full" />
          ))}
        </div>
      )}

      {/* Empty State: No Accounts Connected */}
      {!isLoading && !isError && accounts.length === 0 && (
        <Empty
          icon={<HardDrivesIcon aria-hidden />}
          title="No InstaBox Accounts Connected"
          description="Add one or more InstaBox API keys (single or bulk import) to start monitoring your multi-account VM fleet."
        >
          <Button
            variant="primary"
            size="sm"
            icon={<PlusIcon aria-hidden />}
            render={<Link to="/accounts?add=1" />}
          >
            Add Account
          </Button>
        </Empty>
      )}

      {/* Fleet Inventory Views */}
      {!isLoading && accounts.length > 0 && (
        <>
          {/* MOBILE VIEW (< 768px) */}
          <FleetMobileList
            machines={filteredMachines}
            activeOps={activeOps}
            search={search}
            onSearchChange={handleSearchChange}
            selectedOrg={selectedOrg}
            onOrgChange={(v) => updateParam('org', v)}
            orgOptions={orgOptions}
            selectedState={selectedState}
            onStateChange={(v) => updateParam('state', v)}
            onSelectMachine={(vm) => navigate(`/accounts/${vm.accountId}/vms/${vm.id}`)}
            hasActiveFilters={hasAnyMobileFilters}
            onResetFilters={resetToolbarFilters}
          />

          {/* DESKTOP VIEW (>= 768px) */}
          <div className="hidden md:block">
            <DataTable
              data={filteredMachines}
              columns={columns}
              density="compact"
              searchable
              searchPlaceholder="Search name, ID, template, labels…"
              searchValue={search}
              onSearchChange={handleSearchChange}
              enableColumnVisibility
              enableRowSelection
              onRowClick={(vm) => navigate(`/accounts/${vm.accountId}/vms/${vm.id}`)}
              getRowId={(vm) => vmKey(vm.accountId, vm.id)}
              pageSize={20}
              pageSizeOptions={[10, 20, 50]}
              emptyTitle="No matching sandboxes"
              emptyDescription="No sandboxes match the current filters."
              aria-label="Fleet sandboxes"
              toolbarFilters={
                <>
                  {orgOptions.length > 1 && (
                    <Select
                      value={selectedOrg || 'all'}
                      onValueChange={(value) =>
                        updateParam('org', !value || value === 'all' ? '' : value)
                      }
                    >
                      <SelectTrigger
                        aria-label="Filter by organization"
                        className="h-8 w-auto min-w-36 text-xs"
                      >
                        <SelectValue>
                          {(value: string) =>
                            value === 'all' ? 'All Orgs' : (orgLabelMap.get(value) ?? value)
                          }
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent align="start">
                        <SelectItem value="all">All Orgs</SelectItem>
                        {orgOptions.map(([id, name]) => (
                          <SelectItem key={id} value={id}>
                            {name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}

                  <Select
                    value={selectedState || 'all'}
                    onValueChange={(value) =>
                      updateParam('state', !value || value === 'all' ? '' : value)
                    }
                  >
                    <SelectTrigger
                      aria-label="Filter by state"
                      className="h-8 w-auto min-w-36 text-xs"
                    >
                      <SelectValue>
                        {(value: string) => STATE_LABEL_MAP.get(value) ?? 'All States'}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent align="start">
                      {STATE_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  {hasExternalFilters && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={resetToolbarFilters}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <span>Clear filters</span>
                      <XIcon aria-hidden className="size-3.5" />
                    </Button>
                  )}
                </>
              }
              bulkActions={(selectedRows, clearSelection) => {
                const writableSelected = selectedRows.filter((m) => m.canWrite);
                const wakeableSelected = computeWakeCandidates(selectedRows);
                const targets = writableSelected.map((m) => vmKey(m.accountId, m.id)).join(',');
                const cmdHref =
                  writableSelected.length > 0
                    ? `/commands?targets=${encodeURIComponent(targets)}`
                    : '/commands';

                return (
                  <>
                    <Button
                      variant="secondary"
                      size="xs"
                      disabled={writableSelected.length === 0}
                      icon={<TerminalWindowIcon aria-hidden />}
                      onClick={() => navigate(cmdHref)}
                      title={
                        writableSelected.length > 0
                          ? `Run command on ${writableSelected.length} writable selected VM(s)`
                          : 'Selected VMs are read-only'
                      }
                    >
                      Run Command ({writableSelected.length})
                    </Button>
                    <Button
                      variant="success"
                      size="xs"
                      disabled={wakeableSelected.writable.length === 0}
                      icon={<LightningIcon aria-hidden />}
                      onClick={() => openSelectedWakeDialog(selectedRows, clearSelection)}
                      title={
                        wakeableSelected.writable.length > 0
                          ? `Start ${wakeableSelected.stoppedCount} stopped & resume ${wakeableSelected.suspendedCount} suspended selected VM(s)`
                          : 'No stopped or suspended writable VMs selected'
                      }
                    >
                      Wake Selected ({wakeableSelected.writable.length})
                    </Button>
                  </>
                );
              }}
            />
          </div>
        </>
      )}

      <WakeAllDialog
        open={wakeModalOpen}
        onOpenChange={(open) => {
          if (!open && wakingAll) return;
          setWakeModalOpen(open);
        }}
        scopeLabel={dialogScopeLabel}
        scopeDescription={dialogScopeDescription}
        candidates={activeWakeCandidates}
        wakingAll={wakingAll}
        wakeResult={wakeResult}
        onConfirm={() => void handleConfirmWakeAll()}
      />
    </div>
  );
}
