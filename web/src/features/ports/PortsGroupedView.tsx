import { PlusIcon } from '@phosphor-icons/react';
import { Link } from 'react-router-dom';
import { PortEndpoint } from '@/components/app/PortEndpoint';
import { VMStateBadge } from '@/components/app/StatusBadges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { LayerCard } from '@/components/ui/layer-card';
import { formatRelativeTime } from '@/lib/format';
import { vmKey } from '@/lib/validators';
import type { Operation, PublicPort } from '@/types/instabox';
import { PortAccessBadge, PortRowActions, QuickWakeButton } from './PortsColumns';
import type { PortModalTarget } from './types';

export interface PortGroup {
  key: string;
  accountId: string;
  accountName: string;
  orgName?: string;
  machineId: string;
  machineName: string;
  machineState: string;
  canWrite: boolean;
  ports: PublicPort[];
}

export interface PortsGroupedViewProps {
  groups: PortGroup[];
  activeOps: Record<string, Operation>;
  wakingKey: string | null;
  onWake: (accountId: string, machineId: string, machineName: string, machineState: string) => void;
  onPublishToVM: (target: PortModalTarget) => void;
  onEdit: (port: PublicPort) => void;
  onRotate: (port: PublicPort) => void;
  onUnpublish: (port: PublicPort) => void;
}

export function PortsGroupedView({
  groups,
  activeOps,
  wakingKey,
  onWake,
  onPublishToVM,
  onEdit,
  onRotate,
  onUnpublish,
}: PortsGroupedViewProps) {
  return (
    <div className="space-y-4">
      {groups.map((group) => {
        const groupOpKey = vmKey(group.accountId, group.machineId);
        return (
          <LayerCard key={group.key}>
            <LayerCard.Secondary className="flex-wrap justify-between gap-2 py-4">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to={`/accounts/${group.accountId}/vms/${group.machineId}`}
                  className="font-mono text-sm font-semibold text-primary hover:underline"
                >
                  {group.machineName}
                </Link>
                <VMStateBadge state={group.machineState} />
                <QuickWakeButton
                  accountId={group.accountId}
                  machineId={group.machineId}
                  machineName={group.machineName}
                  machineState={group.machineState}
                  canWrite={group.canWrite}
                  activeOp={activeOps[groupOpKey]}
                  isWaking={wakingKey === groupOpKey}
                  onWake={onWake}
                />
                <Badge variant="neutral">
                  {group.accountName}
                  {group.orgName ? ` · ${group.orgName}` : ''}
                </Badge>
              </div>

              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  {group.ports.length} / 16 ports
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="xs"
                  icon={<PlusIcon aria-hidden />}
                  disabled={!group.canWrite || group.ports.length >= 16}
                  title={
                    !group.canWrite
                      ? 'Account is read-only or lacks machines:write scope'
                      : group.ports.length >= 16
                        ? 'Maximum quota of 16 exposed ports reached'
                        : `Publish port to ${group.machineName}`
                  }
                  onClick={() =>
                    onPublishToVM({
                      accountId: group.accountId,
                      accountName: group.accountName,
                      machineId: group.machineId,
                      machineName: group.machineName,
                      machineState: group.machineState,
                      portsCount: group.ports.length,
                      canWrite: group.canWrite,
                    })
                  }
                >
                  Publish to VM
                </Button>
              </div>
            </LayerCard.Secondary>

            <LayerCard.Primary className={group.ports.length > 0 ? 'gap-0 p-0' : undefined}>
              {group.ports.length === 0 ? (
                <p className="text-xs text-muted-foreground">No ports published yet on this sandbox.</p>
              ) : (
                <div className="divide-y divide-border">
                  {group.ports.map((p) => {
                    const portOpKey = p.accountId ? vmKey(p.accountId, p.machineId) : groupOpKey;
                    return (
                      <div
                        key={`${group.key}-${p.id}-${p.port}`}
                        className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between"
                      >
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="info" className="font-mono font-semibold">
                              :{p.port}
                            </Badge>
                            {p.name && <span className="text-xs font-semibold text-foreground">{p.name}</span>}
                            <Badge variant="neutral" className="font-mono uppercase">
                              {p.protocol}
                            </Badge>
                            <PortAccessBadge access={p.access} />
                            {p.createdAt && (
                              <span className="text-xs text-muted-foreground" title={p.createdAt}>
                                {formatRelativeTime(p.createdAt)}
                              </span>
                            )}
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
                                activeOp={activeOps[portOpKey]}
                                isWaking={wakingKey === portOpKey}
                                onWake={onWake}
                              />
                            }
                          />
                        </div>
                        <div className="shrink-0">
                          <PortRowActions
                            port={p}
                            onEdit={onEdit}
                            onRotate={onRotate}
                            onUnpublish={onUnpublish}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </LayerCard.Primary>
          </LayerCard>
        );
      })}
    </div>
  );
}
