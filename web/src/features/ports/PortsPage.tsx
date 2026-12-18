import {
  ArrowsClockwiseIcon,
  GlobeIcon,
  HardDrivesIcon,
  ListIcon,
  LockIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  ShieldCheckIcon,
  StackIcon,
  XIcon,
} from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PortEndpoint } from '@/components/app/PortEndpoint';
import { VMStateBadge } from '@/components/app/StatusBadges';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { Empty } from '@/components/ui/empty';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { LayerCard } from '@/components/ui/layer-card';
import {
  PageHeader,
  PageHeaderActions,
  PageHeaderDescription,
  PageHeaderHeading,
  PageHeaderRow,
  PageHeaderTitle,
} from '@/components/ui/page-header';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  StatCard,
  StatCardDescription,
  StatCardHeader,
  StatCardLabel,
  StatCardValue,
} from '@/components/ui/stat-card';
import { Switch } from '@/components/ui/switch';
import { useActiveOps } from '@/hooks/useActiveOps';
import { useAppToast } from '@/hooks/useAppToast';
import { api, ApiError } from '@/lib/api';
import { formatRelativeTime } from '@/lib/format';
import { queryKeys } from '@/lib/queryKeys';
import { cn } from '@/lib/utils';
import { vmKey } from '@/lib/validators';
import type { PublicPort } from '@/types/instabox';
import {
  createPortsColumns,
  PortAccessBadge,
  PortRowActions,
  QuickWakeButton,
} from './PortsColumns';
import { type PortGroup, PortsGroupedView } from './PortsGroupedView';
import { PublishPortDialog } from './PublishPortDialog';
import { RotateTokenDialog } from './RotateTokenDialog';
import { TokenRevealDialog } from './TokenRevealDialog';
import type { PortActionTarget, PortModalTarget } from './types';
import { UnpublishPortDialog } from './UnpublishPortDialog';

type ViewMode = 'list' | 'grouped';

const ACCESS_ITEMS: Record<string, string> = {
  all: 'All Access',
  public: 'Public',
  private: 'Private',
};

const PROTOCOL_ITEMS: Record<string, string> = {
  all: 'All Protocols',
  http: 'HTTP',
  tcp: 'TCP (SNI)',
};

export function PortsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { activeOps, recordOperation } = useActiveOps();
  const toast = useAppToast();

  const emptySwitchId = useId();
  const emptySwitchLabelId = useId();

  const portsQuery = useQuery({
    queryKey: queryKeys.ports,
    queryFn: api.getPorts,
  });

  const fleetQuery = useQuery({
    queryKey: queryKeys.fleet,
    queryFn: api.getFleet,
  });

  const ports = useMemo(() => portsQuery.data?.ports ?? [], [portsQuery.data?.ports]);
  const fleet = fleetQuery.data ?? null;
  const loading = portsQuery.isLoading;
  const isRefreshing = portsQuery.isFetching || fleetQuery.isFetching;
  const error = portsQuery.error
    ? portsQuery.error instanceof ApiError
      ? portsQuery.error.message
      : 'Failed to load exposed ports'
    : '';

  const [wakingKey, setWakingKey] = useState<string | null>(null);

  // Dialog states
  const [publishOpen, setPublishOpen] = useState(false);
  const [editingPort, setEditingPort] = useState<PublicPort | null>(null);
  const [fixedTarget, setFixedTarget] = useState<PortModalTarget | undefined>(undefined);
  const [rotateTarget, setRotateTarget] = useState<PortActionTarget | null>(null);
  const [unpublishTarget, setUnpublishTarget] = useState<PortActionTarget | null>(null);
  const [revealedPort, setRevealedPort] = useState<{ port: PublicPort; machineName?: string } | null>(null);

  const accountFilter = searchParams.get('account') || 'all';
  const vmFilter = searchParams.get('vm') || 'all';
  const accessFilter = searchParams.get('access') || 'all';
  const protocolFilter = searchParams.get('protocol') || 'all';
  const searchParam = searchParams.get('q') || '';
  const [searchQuery, setSearchQuery] = useState(searchParam);
  const viewMode: ViewMode = searchParams.get('view') === 'grouped' ? 'grouped' : 'list';
  const showEmptyVMs = searchParams.get('empty') === '1';

  useEffect(() => {
    setSearchQuery(searchParam);
  }, [searchParam]);

  const updateParam = useCallback(
    (key: string, value: string, defaultValue = 'all') => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (!value || value === defaultValue) {
            next.delete(key);
          } else {
            next.set(key, value);
          }
          if (key === 'account') {
            next.delete('vm');
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const handleSearchChange = useCallback(
    (value: string) => {
      setSearchQuery(value);
      updateParam('q', value, '');
    },
    [updateParam],
  );

  const clearFilters = useCallback(() => {
    setSearchQuery('');
    const next = new URLSearchParams();
    if (viewMode === 'grouped') next.set('view', 'grouped');
    if (viewMode === 'grouped' && showEmptyVMs) next.set('empty', '1');
    setSearchParams(next, { replace: true });
  }, [viewMode, showEmptyVMs, setSearchParams]);

  const refreshAll = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.ports }),
      queryClient.invalidateQueries({ queryKey: queryKeys.fleet }),
    ]);
  }, [queryClient]);

  const handleQuickWake = useCallback(
    async (accountId: string, machineId: string, machineName: string, machineState: string) => {
      const key = vmKey(accountId, machineId);
      const action = machineState === 'suspended' ? 'resume' : 'start';
      setWakingKey(key);
      try {
        const op = await api.vmAction(accountId, machineId, action, { machineName });
        recordOperation(accountId, machineId, op);
        toast.success(`Requested ${action === 'resume' ? 'wake' : 'start'} on ${machineName || machineId}.`);
      } catch (err) {
        toast.error(
          err instanceof ApiError ? err.message : `Failed to ${action} ${machineName || machineId}`,
        );
      } finally {
        setWakingKey((prev) => (prev === key ? null : prev));
      }
    },
    [recordOperation, toast],
  );

  const accountSummary = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of ports) {
      const key = p.accountId || '';
      counts.set(key, (counts.get(key) || 0) + 1);
    }

    if (fleet?.accounts && fleet.accounts.length > 0) {
      return fleet.accounts.map((a) => ({
        id: a.id,
        name: a.name,
        enabled: a.enabled,
        readOnly: a.readOnly,
        lastSyncStatus: a.lastSyncStatus,
        canWrite: a.canWrite,
        count: counts.get(a.id) || 0,
      }));
    }

    const seen = new Map<
      string,
      {
        id: string;
        name: string;
        enabled: boolean;
        readOnly: boolean;
        lastSyncStatus: string;
        canWrite: boolean;
        count: number;
      }
    >();
    for (const p of ports) {
      const id = p.accountId || '';
      if (!seen.has(id)) {
        seen.set(id, {
          id,
          name: p.accountName || id,
          enabled: true,
          readOnly: p.canWrite === false,
          lastSyncStatus: 'ok',
          canWrite: p.canWrite ?? true,
          count: counts.get(id) || 0,
        });
      }
    }
    return Array.from(seen.values());
  }, [fleet?.accounts, ports]);

  const vmOptions = useMemo(() => {
    if (fleet?.machines && fleet.machines.length > 0) {
      return fleet.machines
        .filter((m) => accountFilter === 'all' || m.accountId === accountFilter)
        .map((m) => ({
          id: m.id,
          name: m.name,
          accountId: m.accountId,
          accountName: m.accountName,
        }));
    }
    const seen = new Map<string, { id: string; name: string; accountId: string; accountName: string }>();
    for (const p of ports) {
      if (accountFilter !== 'all' && p.accountId !== accountFilter) continue;
      if (!seen.has(p.machineId)) {
        seen.set(p.machineId, {
          id: p.machineId,
          name: p.machineName || p.machineId,
          accountId: p.accountId || '',
          accountName: p.accountName || '',
        });
      }
    }
    return Array.from(seen.values());
  }, [fleet?.machines, ports, accountFilter]);

  const vmSelectItems = useMemo(() => {
    const map: Record<string, string> = { all: 'All Sandboxes' };
    for (const vm of vmOptions) {
      map[vm.id] =
        accountFilter === 'all' && vm.accountName ? `${vm.name} (${vm.accountName})` : vm.name;
    }
    if (vmFilter !== 'all' && !map[vmFilter]) {
      map[vmFilter] = vmFilter;
    }
    return map;
  }, [vmOptions, accountFilter, vmFilter]);

  const filteredPorts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ports
      .filter((p) => {
        if (accountFilter !== 'all' && p.accountId !== accountFilter) return false;
        if (vmFilter !== 'all' && p.machineId !== vmFilter) return false;
        if (accessFilter !== 'all' && p.access !== accessFilter) return false;
        if (protocolFilter !== 'all' && p.protocol.toLowerCase() !== protocolFilter) return false;
        if (q) {
          const haystack = [
            String(p.port),
            p.name,
            p.url,
            p.address,
            p.machineName,
            p.machineId,
            p.accountName,
            p.orgName,
            p.protocol,
            p.access,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const accCmp = (a.accountName || a.accountId || '').localeCompare(b.accountName || b.accountId || '');
        if (accCmp !== 0) return accCmp;
        const vmCmp = (a.machineName || a.machineId).localeCompare(b.machineName || b.machineId);
        if (vmCmp !== 0) return vmCmp;
        return a.port - b.port;
      });
  }, [ports, accountFilter, vmFilter, accessFilter, protocolFilter, searchQuery]);

  const groupedPorts = useMemo<PortGroup[]>(() => {
    const vmQuotaMap = new Map<string, { state: string; canWrite: boolean; orgName: string }>();
    for (const m of fleet?.machines ?? []) {
      vmQuotaMap.set(vmKey(m.accountId, m.id), {
        state: m.state,
        canWrite: m.canWrite,
        orgName: m.orgName,
      });
    }

    const totalPortsByVM = new Set<string>();
    for (const p of ports) {
      totalPortsByVM.add(vmKey(p.accountId || '', p.machineId));
    }

    const groups = new Map<string, PortGroup>();
    for (const p of filteredPorts) {
      const accId = p.accountId || '';
      const key = vmKey(accId, p.machineId);
      const vmInfo = vmQuotaMap.get(key);
      let grp = groups.get(key);
      if (!grp) {
        grp = {
          key,
          accountId: accId,
          accountName: p.accountName || accId,
          orgName: p.orgName || vmInfo?.orgName,
          machineId: p.machineId,
          machineName: p.machineName || p.machineId,
          machineState: p.machineState || vmInfo?.state || 'unknown',
          canWrite: p.canWrite ?? vmInfo?.canWrite ?? true,
          ports: [],
        };
        groups.set(key, grp);
      }
      grp.ports.push(p);
    }

    if (viewMode === 'grouped' && showEmptyVMs && fleet?.machines) {
      const q = searchQuery.trim().toLowerCase();
      for (const m of fleet.machines) {
        const key = vmKey(m.accountId, m.id);
        if (groups.has(key) || totalPortsByVM.has(key)) continue;
        if (accountFilter !== 'all' && m.accountId !== accountFilter) continue;
        if (vmFilter !== 'all' && m.id !== vmFilter) continue;
        if (q) {
          const hay = [m.name, m.id, m.accountName, m.orgName, m.state].filter(Boolean).join(' ').toLowerCase();
          if (!hay.includes(q)) continue;
        }
        groups.set(key, {
          key,
          accountId: m.accountId,
          accountName: m.accountName,
          orgName: m.orgName,
          machineId: m.id,
          machineName: m.name,
          machineState: m.state,
          canWrite: m.canWrite,
          ports: [],
        });
      }
    }

    return Array.from(groups.values());
  }, [filteredPorts, ports, fleet?.machines, viewMode, showEmptyVMs, accountFilter, vmFilter, searchQuery]);

  const stats = useMemo(() => {
    let publicCount = 0;
    let privateCount = 0;
    let tcpCount = 0;
    let runningCount = 0;
    for (const p of ports) {
      if (p.access === 'private') privateCount++;
      else publicCount++;
      if (p.protocol.toLowerCase() === 'tcp') tcpCount++;
      if (p.machineState === 'running') runningCount++;
    }
    return {
      total: ports.length,
      publicCount,
      privateCount,
      tcpCount,
      httpCount: ports.length - tcpCount,
      runningCount,
      offlineCount: ports.length - runningCount,
    };
  }, [ports]);

  const hasWritableAccounts = useMemo(() => {
    if (!fleet?.accounts || fleet.accounts.length === 0) return ports.some((p) => p.canWrite !== false);
    return fleet.accounts.some((a) => a.enabled && a.canWrite);
  }, [fleet?.accounts, ports]);

  const hasActiveFilters =
    accountFilter !== 'all' ||
    vmFilter !== 'all' ||
    accessFilter !== 'all' ||
    protocolFilter !== 'all' ||
    Boolean(searchQuery.trim());

  const hasVisibleRows = viewMode === 'grouped' ? groupedPorts.length > 0 : filteredPorts.length > 0;

  const openPublishNew = useCallback((target?: PortModalTarget) => {
    setEditingPort(null);
    setFixedTarget(target);
    setPublishOpen(true);
  }, []);

  const openEditPort = useCallback((port: PublicPort) => {
    setEditingPort(port);
    setFixedTarget({
      accountId: port.accountId || '',
      accountName: port.accountName,
      machineId: port.machineId,
      machineName: port.machineName,
      machineState: port.machineState,
      canWrite: port.canWrite,
    });
    setPublishOpen(true);
  }, []);

  const toPortActionTarget = useCallback(
    (p: PublicPort): PortActionTarget => ({
      accountId: p.accountId || '',
      machineId: p.machineId,
      machineName: p.machineName,
      port: p,
    }),
    [],
  );

  const handleRotateClick = useCallback(
    (p: PublicPort) => setRotateTarget(toPortActionTarget(p)),
    [toPortActionTarget],
  );

  const handleUnpublishClick = useCallback(
    (p: PublicPort) => setUnpublishTarget(toPortActionTarget(p)),
    [toPortActionTarget],
  );

  const columns = useMemo(
    () =>
      createPortsColumns({
        activeOps,
        wakingKey,
        onWake: (accountId, machineId, machineName, machineState) =>
          void handleQuickWake(accountId, machineId, machineName, machineState),
        onEdit: openEditPort,
        onRotate: handleRotateClick,
        onUnpublish: handleUnpublishClick,
      }),
    [activeOps, wakingKey, handleQuickWake, openEditPort, handleRotateClick, handleUnpublishClick],
  );

  return (
    <div className="space-y-4">
      <PageHeader>
        <PageHeaderRow>
          <PageHeaderHeading>
            <PageHeaderTitle>Exposed Ports</PageHeaderTitle>
            <PageHeaderDescription>
              Publish, protect, rotate access tokens, and inspect live HTTP &amp; TCP endpoints across all accounts.
            </PageHeaderDescription>
          </PageHeaderHeading>
          <PageHeaderActions>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={isRefreshing && !loading}
              icon={<ArrowsClockwiseIcon aria-hidden />}
              onClick={() => void refreshAll()}
            >
              Refresh
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              icon={<PlusIcon aria-hidden />}
              disabled={(fleet?.machines?.length ?? 0) === 0}
              title={
                (fleet?.machines?.length ?? 0) === 0
                  ? 'Add an account with at least one sandbox first'
                  : !hasWritableAccounts
                    ? 'No writable accounts enabled (modal will show read-only status)'
                    : 'Publish a new sandbox port'
              }
              onClick={() => openPublishNew()}
            >
              Publish Port
            </Button>
          </PageHeaderActions>
        </PageHeaderRow>
      </PageHeader>

      {/* 4 KPI StatCards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard density="compact">
          <StatCardHeader>
            <StatCardLabel>Total Published</StatCardLabel>
            <HardDrivesIcon aria-hidden />
          </StatCardHeader>
          <StatCardValue className="font-mono">{stats.total}</StatCardValue>
          <StatCardDescription>
            {stats.httpCount} HTTP · {stats.tcpCount} TCP
          </StatCardDescription>
        </StatCard>

        <StatCard density="compact">
          <StatCardHeader>
            <StatCardLabel>Public Ingress</StatCardLabel>
            <GlobeIcon aria-hidden />
          </StatCardHeader>
          <StatCardValue className="font-mono text-success-tint-foreground">{stats.publicCount}</StatCardValue>
          <StatCardDescription>Direct access without token</StatCardDescription>
        </StatCard>

        <StatCard density="compact">
          <StatCardHeader>
            <StatCardLabel>Private (Token)</StatCardLabel>
            <LockIcon aria-hidden />
          </StatCardHeader>
          <StatCardValue className="font-mono text-warning-tint-foreground">{stats.privateCount}</StatCardValue>
          <StatCardDescription>Protected by one-time secret</StatCardDescription>
        </StatCard>

        <StatCard density="compact">
          <StatCardHeader>
            <StatCardLabel>Live Reachable</StatCardLabel>
            <ShieldCheckIcon aria-hidden />
          </StatCardHeader>
          <StatCardValue className="font-mono">{stats.runningCount}</StatCardValue>
          <StatCardDescription>
            {stats.offlineCount > 0 ? `${stats.offlineCount} on offline VM (503)` : 'All mapped to running VMs'}
          </StatCardDescription>
        </StatCard>
      </div>

      {error && (
        <Alert variant="destructive" title="Failed to load exposed ports">
          {error}
        </Alert>
      )}

      {/* Account Quick-Filter Pill Bar */}
      {accountSummary.length > 0 && (
        <div role="group" aria-label="Filter by account" className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant={accountFilter === 'all' ? 'primary' : 'secondary'}
            size="xs"
            aria-pressed={accountFilter === 'all'}
            className="h-7 gap-1.5 rounded-full pl-3 pr-1.5 leading-none"
            onClick={() => updateParam('account', 'all')}
          >
            <span className="leading-none">All Accounts</span>
            <span
              className={cn(
                'inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1.5 text-[11px] font-medium leading-none tabular-nums',
                accountFilter === 'all'
                  ? 'bg-primary-foreground/20 text-primary-foreground'
                  : 'bg-muted text-muted-foreground',
              )}
            >
              {ports.length}
            </span>
          </Button>
          {accountSummary.map((acc) => {
            const active = accountFilter === acc.id;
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
                type="button"
                variant={active ? 'primary' : 'secondary'}
                size="xs"
                aria-pressed={active}
                className="h-7 gap-1.5 rounded-full pl-2.5 pr-1.5 leading-none"
                onClick={() => updateParam('account', active ? 'all' : acc.id)}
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
                  {acc.count}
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

      {/* Filter & View Toggle Bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg bg-card p-3 ring-1 ring-border">
        <InputGroup className="min-w-[200px] flex-1">
          <InputGroupAddon className="pr-0">
            <MagnifyingGlassIcon aria-hidden />
          </InputGroupAddon>
          <InputGroupInput
            size="sm"
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="Search port, name, URL, SNI address, VM…"
            aria-label="Search exposed ports"
          />
          {searchQuery && (
            <span className="flex shrink-0 items-center pr-1">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                shape="square"
                aria-label="Clear search"
                onClick={() => handleSearchChange('')}
              >
                <XIcon aria-hidden className="size-3.5" />
              </Button>
            </span>
          )}
        </InputGroup>

        <Select
          items={vmSelectItems}
          value={vmFilter}
          onValueChange={(val) => updateParam('vm', val ?? 'all')}
        >
          <SelectTrigger aria-label="Filter by sandbox" className="h-8 w-auto min-w-[160px] text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Sandboxes</SelectItem>
            {vmOptions.map((vm) => (
              <SelectItem key={vm.id} value={vm.id}>
                {vm.name}
                {accountFilter === 'all' && vm.accountName ? ` (${vm.accountName})` : ''}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          items={ACCESS_ITEMS}
          value={accessFilter}
          onValueChange={(val) => updateParam('access', val ?? 'all')}
        >
          <SelectTrigger aria-label="Filter by access" className="h-8 w-auto min-w-[120px] text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Access</SelectItem>
            <SelectItem value="public">Public</SelectItem>
            <SelectItem value="private">Private</SelectItem>
          </SelectContent>
        </Select>

        <Select
          items={PROTOCOL_ITEMS}
          value={protocolFilter}
          onValueChange={(val) => updateParam('protocol', val ?? 'all')}
        >
          <SelectTrigger aria-label="Filter by protocol" className="h-8 w-auto min-w-[130px] text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Protocols</SelectItem>
            <SelectItem value="http">HTTP</SelectItem>
            <SelectItem value="tcp">TCP (SNI)</SelectItem>
          </SelectContent>
        </Select>

        {hasActiveFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            icon={<XIcon aria-hidden />}
            onClick={clearFilters}
          >
            Clear
          </Button>
        )}

        {viewMode === 'grouped' && (
          <div className="inline-flex items-center gap-2 rounded-md bg-muted/60 px-2.5 py-1.5 ring-1 ring-border">
            <Switch
              id={emptySwitchId}
              size="sm"
              checked={showEmptyVMs}
              aria-labelledby={emptySwitchLabelId}
              onCheckedChange={(checked) => updateParam('empty', checked ? '1' : '', '')}
            />
            <label
              id={emptySwitchLabelId}
              htmlFor={emptySwitchId}
              className="cursor-pointer text-xs font-medium text-foreground select-none"
            >
              Show VMs with 0 ports
            </label>
          </div>
        )}

        <div
          role="group"
          aria-label="View mode"
          className="ml-auto inline-flex items-center gap-0.5 rounded-lg bg-accent p-0.5 ring-1 ring-border"
        >
          <button
            type="button"
            aria-pressed={viewMode === 'list'}
            onClick={() => updateParam('view', 'list', 'list')}
            className={cn(
              'inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors outline-none focus-visible:ring-[1.5px] focus-visible:ring-ring/50 [&_svg]:size-3.5',
              viewMode === 'list'
                ? 'bg-card text-foreground shadow-xs ring-1 ring-input'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <ListIcon aria-hidden />
            <span>List</span>
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'grouped'}
            onClick={() => updateParam('view', 'grouped', 'list')}
            className={cn(
              'inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors outline-none focus-visible:ring-[1.5px] focus-visible:ring-ring/50 [&_svg]:size-3.5',
              viewMode === 'grouped'
                ? 'bg-card text-foreground shadow-xs ring-1 ring-input'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <StackIcon aria-hidden />
            <span>Grouped by VM</span>
          </button>
        </div>
      </div>

      {/* Loading / Empty / Grouped / Flat List */}
      {loading ? (
        <LayerCard role="status" aria-label="Loading exposed ports" className="space-y-3 p-4">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </LayerCard>
      ) : !hasVisibleRows ? (
        <Empty
          icon={<GlobeIcon aria-hidden />}
          title={ports.length === 0 ? 'No exposed ports yet' : 'No exposed ports match your filters'}
          description={
            ports.length === 0
              ? 'Expose HTTP apps or TCP services from any sandbox without using CLI commands.'
              : 'Try broadening your search query, toggling "Show VMs with 0 ports" in Grouped view, or resetting filters.'
          }
        >
          <div className="flex flex-wrap items-center justify-center gap-2">
            {ports.length > 0 && hasActiveFilters && (
              <Button type="button" variant="secondary" size="sm" onClick={clearFilters}>
                Reset Filters
              </Button>
            )}
            {(fleet?.machines?.length ?? 0) > 0 && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                icon={<PlusIcon aria-hidden />}
                onClick={() => openPublishNew()}
              >
                Publish Port
              </Button>
            )}
          </div>
        </Empty>
      ) : viewMode === 'grouped' ? (
        <PortsGroupedView
          groups={groupedPorts}
          activeOps={activeOps}
          wakingKey={wakingKey}
          onWake={(accountId, machineId, machineName, machineState) =>
            void handleQuickWake(accountId, machineId, machineName, machineState)
          }
          onPublishToVM={(target) => openPublishNew(target)}
          onEdit={openEditPort}
          onRotate={handleRotateClick}
          onUnpublish={handleUnpublishClick}
        />
      ) : (
        <>
          {/* Mobile LayerCard Stack */}
          <div className="space-y-3 md:hidden">
            {filteredPorts.map((p) => {
              const opKey = p.accountId ? vmKey(p.accountId, p.machineId) : '';
              return (
                <LayerCard
                  key={`mob-${p.accountId}-${p.machineId}-${p.id}-${p.port}`}
                  className="space-y-3 p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="info" className="font-mono font-semibold">
                          :{p.port}
                        </Badge>
                        {p.name && <span className="text-xs font-semibold text-foreground">{p.name}</span>}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                        <Link
                          to={`/accounts/${p.accountId}/vms/${p.machineId}`}
                          className="font-mono font-medium text-primary hover:underline"
                        >
                          {p.machineName || p.machineId}
                        </Link>
                        {p.machineState && <VMStateBadge state={p.machineState} />}
                      </div>
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        {p.accountName}
                        {p.orgName ? ` · ${p.orgName}` : ''}
                        {p.createdAt ? ` · ${formatRelativeTime(p.createdAt)}` : ''}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <Badge variant="neutral" className="font-mono uppercase">
                        {p.protocol}
                      </Badge>
                      <PortAccessBadge access={p.access} />
                    </div>
                  </div>

                  <PortEndpoint
                    port={p}
                    offlineAction={
                      <QuickWakeButton
                        accountId={p.accountId}
                        machineId={p.machineId}
                        machineName={p.machineName}
                        machineState={p.machineState}
                        canWrite={p.canWrite !== false}
                        activeOp={opKey ? activeOps[opKey] : undefined}
                        isWaking={Boolean(opKey && wakingKey === opKey)}
                        onWake={(accountId, machineId, machineName, machineState) =>
                          void handleQuickWake(accountId, machineId, machineName, machineState)
                        }
                      />
                    }
                  />

                  <PortRowActions
                    port={p}
                    compact
                    onEdit={openEditPort}
                    onRotate={handleRotateClick}
                    onUnpublish={handleUnpublishClick}
                  />
                </LayerCard>
              );
            })}
          </div>

          {/* Desktop Sortable Kumi DataTable */}
          <div className="hidden md:block">
            <DataTable
              data={filteredPorts}
              columns={columns}
              density="compact"
              enablePagination={filteredPorts.length > 20}
              pageSize={20}
              pageSizeOptions={[10, 20, 50]}
              getRowId={(p) => `${p.accountId || ''}-${p.machineId}-${p.id}-${p.port}`}
              aria-label="Exposed ports"
            />
          </div>
        </>
      )}

      {/* Dialogs */}
      <PublishPortDialog
        isOpen={publishOpen}
        onClose={() => {
          setPublishOpen(false);
          setEditingPort(null);
          setFixedTarget(undefined);
        }}
        fleet={fleet}
        fixedTarget={fixedTarget}
        editingPort={editingPort}
        existingPorts={ports}
        defaultAccountId={accountFilter !== 'all' ? accountFilter : undefined}
        defaultMachineId={vmFilter !== 'all' ? vmFilter : undefined}
        onSwitchToEdit={(existing) => openEditPort(existing)}
        onPublished={(result) => {
          toast.success(
            editingPort
              ? `Updated port :${result.port} (${result.access}).`
              : `Published port :${result.port} (${result.protocol.toUpperCase()}, ${result.access}).`,
          );
          void refreshAll();
        }}
      />

      <RotateTokenDialog
        target={rotateTarget}
        onClose={() => setRotateTarget(null)}
        onRotated={(updated) => {
          const machineName = rotateTarget?.machineName;
          setRotateTarget(null);
          setRevealedPort({ port: updated, machineName });
          toast.success(`Rotated private token for port :${updated.port}.`);
          void refreshAll();
        }}
      />

      <UnpublishPortDialog
        target={unpublishTarget}
        onClose={() => setUnpublishTarget(null)}
        onUnpublished={() => {
          const removedPort = unpublishTarget?.port.port;
          setUnpublishTarget(null);
          toast.success(`Unpublished port :${removedPort}.`);
          void refreshAll();
        }}
      />

      <TokenRevealDialog
        port={revealedPort?.port ?? null}
        machineName={revealedPort?.machineName}
        onClose={() => setRevealedPort(null)}
      />
    </div>
  );
}
