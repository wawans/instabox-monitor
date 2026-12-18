import { HardDrivesIcon, MagnifyingGlassIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import type * as React from 'react';
import { VMStateBadge } from '@/components/app/StatusBadges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Empty } from '@/components/ui/empty';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { LayerCard } from '@/components/ui/layer-card';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { vmKey } from '@/lib/validators';
import type { Account, FleetMachine } from '@/types/instabox';

export type TargetStateFilter = 'all' | 'running' | 'suspended' | 'stopped';

const STATE_FILTER_ITEMS: ReadonlyArray<{ value: TargetStateFilter; label: string }> = [
  { value: 'all', label: 'All States' },
  { value: 'running', label: 'Running' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'stopped', label: 'Stopped' },
];

export interface TargetVMPickerProps {
  containerRef?: React.Ref<HTMLDivElement>;
  accounts: Account[];
  filteredMachines: FleetMachine[];
  totalMachines: number;
  selectedTargets: Set<string>;
  targetSearch: string;
  onTargetSearchChange: (value: string) => void;
  targetAccountFilter: string;
  onTargetAccountFilterChange: (value: string) => void;
  targetStateFilter: TargetStateFilter;
  onTargetStateFilterChange: (value: TargetStateFilter) => void;
  onToggleTarget: (key: string) => void;
  onSelectAllRunning: () => void;
  onSelectAllFiltered: () => void;
  onClearSelection: () => void;
}

export function TargetVMPicker({
  containerRef,
  accounts,
  filteredMachines,
  totalMachines,
  selectedTargets,
  targetSearch,
  onTargetSearchChange,
  targetAccountFilter,
  onTargetAccountFilterChange,
  targetStateFilter,
  onTargetStateFilterChange,
  onToggleTarget,
  onSelectAllRunning,
  onSelectAllFiltered,
  onClearSelection,
}: TargetVMPickerProps) {
  const accountItems = useMemo(
    () => [
      { value: 'all', label: 'All Accounts' },
      ...accounts.map((account) => ({ value: account.id, label: account.name })),
    ],
    [accounts],
  );

  return (
    <LayerCard ref={containerRef} className="h-full">
      <LayerCard.Secondary className="flex-wrap justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground tabular-nums">
          Target VMs ({selectedTargets.size} / {totalMachines})
        </h2>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button variant="secondary" size="xs" onClick={onSelectAllRunning}>
            Select Running
          </Button>
          <Button variant="secondary" size="xs" onClick={onSelectAllFiltered}>
            Select All
          </Button>
          <Button
            variant="ghost"
            size="xs"
            disabled={selectedTargets.size === 0}
            onClick={onClearSelection}
          >
            Clear
          </Button>
        </div>
      </LayerCard.Secondary>

      <LayerCard.Primary className="flex-1 gap-3">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <InputGroup>
            <InputGroupAddon>
              <MagnifyingGlassIcon aria-hidden />
            </InputGroupAddon>
            <InputGroupInput
              size="sm"
              type="text"
              value={targetSearch}
              onChange={(e) => onTargetSearchChange(e.target.value)}
              placeholder="Filter VMs..."
              aria-label="Filter target VMs"
            />
          </InputGroup>

          <Select
            items={accountItems}
            value={targetAccountFilter}
            onValueChange={(value) => onTargetAccountFilterChange(value ?? 'all')}
          >
            <SelectTrigger className="h-8 text-xs" aria-label="Filter by account">
              <SelectValue placeholder="All Accounts" />
            </SelectTrigger>
            <SelectContent>
              {accountItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            items={STATE_FILTER_ITEMS}
            value={targetStateFilter}
            onValueChange={(value) =>
              onTargetStateFilterChange((value as TargetStateFilter | null) ?? 'all')
            }
          >
            <SelectTrigger className="h-8 text-xs" aria-label="Filter by VM state">
              <SelectValue placeholder="All States" />
            </SelectTrigger>
            <SelectContent>
              {STATE_FILTER_ITEMS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {filteredMachines.length === 0 ? (
          <Empty
            icon={<HardDrivesIcon aria-hidden />}
            title="No VMs match filters"
            description="Adjust search, account, or state filters to choose targets."
            className="flex-1 py-8 ring-0"
          />
        ) : (
          <ScrollArea
            className="max-h-80 flex-1 rounded-lg bg-recessed/50 ring-1 ring-border"
            viewportClassName="max-h-80"
          >
            <div className="space-y-2 p-3 pr-3.5">
              {filteredMachines.map((m) => {
                const key = vmKey(m.accountId, m.id);
                const checked = selectedTargets.has(key);
                const disabled = !m.canWrite;

                return (
                  <label
                    key={key}
                    className={cn(
                      'flex items-center justify-between gap-3 rounded-md px-3.5 py-2.5 text-xs ring-1 transition-colors',
                      disabled
                        ? 'cursor-not-allowed bg-muted/60 opacity-60 ring-border'
                        : checked
                          ? 'cursor-pointer bg-info-tint/60 ring-info/40'
                          : 'cursor-pointer bg-card ring-border hover:bg-accent/50',
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Checkbox
                        size="sm"
                        disabled={disabled}
                        checked={checked}
                        onCheckedChange={() => onToggleTarget(key)}
                        aria-label={`Select ${m.name} (${m.accountName})`}
                      />
                      <div className="min-w-0">
                        <div className="truncate font-medium text-foreground">{m.name}</div>
                        <div className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
                          {m.accountName} · {m.id}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {!m.canWrite && (
                        <Badge variant="neutral">{m.readOnly ? 'RO' : 'Disabled'}</Badge>
                      )}
                      <VMStateBadge state={m.state} />
                    </div>
                  </label>
                );
              })}
            </div>
          </ScrollArea>
        )}
      </LayerCard.Primary>
    </LayerCard>
  );
}
