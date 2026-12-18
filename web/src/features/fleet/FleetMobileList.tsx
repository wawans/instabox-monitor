import {
  CaretRightIcon,
  GlobeIcon,
  HardDrivesIcon,
  MagnifyingGlassIcon,
  XIcon,
} from '@phosphor-icons/react';
import { Link } from 'react-router-dom';
import { LifecycleControls } from '@/components/app/LifecycleControls';
import { VMStateBadge, VMWarningBadges } from '@/components/app/StatusBadges';
import { TelemetryMeter } from '@/components/app/TelemetryMeter';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Empty } from '@/components/ui/empty';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { LayerCard } from '@/components/ui/layer-card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { formatMemMiB, formatRelativeTime, formatUptime } from '@/lib/format';
import { vmKey } from '@/lib/validators';
import type { FleetMachine, Operation } from '@/types/instabox';
import { CopyVMIdButton } from './FleetColumns';

const STATE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'all', label: 'All States' },
  { value: 'running', label: 'Running' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'stopped', label: 'Stopped' },
  { value: 'transitioning', label: 'Transitioning' },
  { value: 'error', label: 'Error' },
];

const STATE_LABEL_MAP = new Map(STATE_OPTIONS.map((opt) => [opt.value, opt.label]));

export interface FleetMobileListProps {
  machines: FleetMachine[];
  activeOps: Record<string, Operation>;
  search: string;
  onSearchChange: (value: string) => void;
  selectedOrg: string;
  onOrgChange: (value: string) => void;
  orgOptions: Array<[string, string]>;
  selectedState: string;
  onStateChange: (value: string) => void;
  onSelectMachine: (vm: FleetMachine) => void;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
}

export function FleetMobileList({
  machines,
  activeOps,
  search,
  onSearchChange,
  selectedOrg,
  onOrgChange,
  orgOptions,
  selectedState,
  onStateChange,
  onSelectMachine,
  hasActiveFilters,
  onResetFilters,
}: FleetMobileListProps) {
  const orgLabelMap = new Map(orgOptions);

  return (
    <div className="space-y-3 md:hidden">
      {/* Compact mobile search & filter bar */}
      <div className="space-y-2 rounded-lg bg-card p-3 ring-1 ring-border">
        <InputGroup>
          <InputGroupAddon className="pr-0">
            <MagnifyingGlassIcon aria-hidden />
          </InputGroupAddon>
          <InputGroupInput
            size="sm"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search sandboxes…"
            aria-label="Search sandboxes"
          />
          {search.length > 0 && (
            <span className="flex shrink-0 items-center pr-1">
              <Button
                variant="ghost"
                size="xs"
                shape="square"
                onClick={() => onSearchChange('')}
                aria-label="Clear mobile search"
              >
                <XIcon aria-hidden className="size-3.5" />
              </Button>
            </span>
          )}
        </InputGroup>

        <div className="flex flex-wrap items-center gap-2">
          {orgOptions.length > 1 && (
            <Select
              value={selectedOrg || 'all'}
              onValueChange={(value) => onOrgChange(!value || value === 'all' ? '' : value)}
            >
              <SelectTrigger
                aria-label="Filter by organization (mobile)"
                className="h-8 flex-1 text-xs"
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
            onValueChange={(value) => onStateChange(!value || value === 'all' ? '' : value)}
          >
            <SelectTrigger aria-label="Filter by state (mobile)" className="h-8 flex-1 text-xs">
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

          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onResetFilters}
              className="text-muted-foreground hover:text-foreground"
            >
              <span>Reset</span>
              <XIcon aria-hidden className="size-3.5" />
            </Button>
          )}
        </div>
      </div>

      {machines.length === 0 ? (
        <Empty
          icon={<HardDrivesIcon aria-hidden />}
          title="No matching sandboxes"
          description="No sandboxes match the current filters."
        >
          {hasActiveFilters && (
            <Button variant="secondary" size="sm" onClick={onResetFilters}>
              Clear filters
            </Button>
          )}
        </Empty>
      ) : (
        <div className="space-y-3">
          {machines.map((vm) => {
            const opKey = vmKey(vm.accountId, vm.id);
            const diskSize = vm.storage?.sizeGiB ?? vm.spec.persistentDiskGiB ?? 0;
            const detailPath = `/accounts/${vm.accountId}/vms/${vm.id}`;

            return (
              <LayerCard
                key={opKey}
                className="cursor-pointer transition-colors"
                onClick={(event) => {
                  const target = event.target as HTMLElement | null;
                  if (
                    target?.closest(
                      "button, a, input, select, textarea, [role='checkbox'], [role='switch'], [data-stop-row-click]",
                    )
                  ) {
                    return;
                  }
                  onSelectMachine(vm);
                }}
              >
                {/* Phase 6.1 rule: intentionally hide vm.orgName from Fleet list cards */}
                <LayerCard.Secondary className="justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-xs font-medium text-foreground">
                      {vm.accountName}
                    </span>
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
                  <VMStateBadge state={vm.state} />
                </LayerCard.Secondary>

                <LayerCard.Primary className="gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <Link
                      to={detailPath}
                      className="group flex min-w-0 items-center justify-between gap-2 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <h2 className="truncate text-sm font-semibold text-foreground group-hover:text-primary">
                        {vm.name}
                      </h2>
                      <CaretRightIcon
                        className="size-4 shrink-0 text-muted-foreground"
                        aria-hidden
                      />
                    </Link>
                    <div className="flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
                      <span className="max-w-[160px] truncate" title={vm.id}>
                        {vm.id}
                      </span>
                      <CopyVMIdButton id={vm.id} />
                    </div>
                  </div>

                  <VMWarningBadges vm={vm} liveMetrics={vm.liveMetrics} />

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="neutral" className="font-mono text-[11px]">
                      {vm.spec.vcpus}c / {formatMemMiB(vm.spec.memMiB)}
                      {diskSize > 0 ? ` / ${diskSize}G` : ''}
                    </Badge>
                    {vm.spec.gpus ? (
                      <Badge variant="info" className="font-mono text-[11px]">
                        {vm.spec.gpus}x {vm.spec.gpuType || 'GPU'}
                      </Badge>
                    ) : null}
                    {vm.portsCount > 0 && (
                      <Badge
                        variant="info"
                        icon={<GlobeIcon aria-hidden />}
                        className="font-mono text-[11px]"
                      >
                        {vm.portsCount}
                      </Badge>
                    )}
                  </div>

                  {vm.state === 'running' && vm.liveMetrics ? (
                    <div className="space-y-1.5 rounded-md bg-recessed p-2.5 ring-1 ring-border">
                      <TelemetryMeter label="CPU" pct={vm.liveMetrics.cpuUsedPct} tone="info" />
                      <TelemetryMeter label="RAM" pct={vm.liveMetrics.memUsedPct} tone="success" />
                      {vm.liveMetrics.diskUsedPct !== undefined && (
                        <TelemetryMeter
                          label="DSK"
                          pct={vm.liveMetrics.diskUsedPct}
                          tone="primary"
                        />
                      )}
                    </div>
                  ) : (
                    <div className="text-[11px] text-muted-foreground">
                      {vm.state === 'running'
                        ? `Uptime: ${formatUptime(vm.runStartedAt)}`
                        : vm.state === 'suspended'
                          ? `Suspended ${formatRelativeTime(vm.autoSuspendedAt || vm.updatedAt)}`
                          : `Updated ${formatRelativeTime(vm.updatedAt || vm.createdAt)}`}
                    </div>
                  )}

                  <div className="border-t border-border pt-3">
                    <LifecycleControls
                      accountId={vm.accountId}
                      machineId={vm.id}
                      machineName={vm.name}
                      state={vm.state}
                      canWrite={vm.canWrite}
                      activeOperation={activeOps[opKey]}
                      mobileFullWidth
                    />
                  </div>
                </LayerCard.Primary>
              </LayerCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
