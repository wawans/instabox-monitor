import { HardDriveIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { Badge } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { Empty } from '@/components/ui/empty';
import { LayerCard } from '@/components/ui/layer-card';
import { Meter } from '@/components/ui/meter';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';
import { formatBytes } from '@/lib/format';
import { queryKeys } from '@/lib/queryKeys';
import type { Machine, MachineFilesystem } from '@/types/instabox';

function getDiskMeterVariant(level: MachineFilesystem['level']) {
  if (level === 'full' || level === 'critical') return 'destructive' as const;
  if (level === 'high') return 'warning' as const;
  return 'primary' as const;
}

function getDiskBadgeVariant(level: MachineFilesystem['level']) {
  if (level === 'ok') return 'success' as const;
  if (level === 'high') return 'warning' as const;
  return 'danger' as const;
}

export function VMDiskTab({
  accountId,
  machineId,
  vm,
}: {
  accountId: string;
  machineId: string;
  vm: Machine;
}) {
  const query = useQuery({
    queryKey: queryKeys.vmDisk(accountId, machineId),
    queryFn: () => api.getVMDisk(accountId, machineId),
    enabled: Boolean(accountId && machineId),
  });

  const disk = query.data;
  const filesystems = disk?.filesystems ?? [];
  const warning = disk?.warning && disk.warning.level !== 'ok' ? disk.warning : null;

  return (
    <div className="space-y-4">
      {warning && (
        <Banner
          variant={warning.level === 'critical' || warning.level === 'full' ? 'error' : 'alert'}
          size="sm"
        >
          <span>
            <strong className="font-mono">{warning.mount}</strong> ({warning.level}): {warning.message}
          </span>
        </Banner>
      )}

      {query.isPending ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {Array.from({ length: 2 }).map((_, index) => (
            <LayerCard key={index}>
              <LayerCard.Secondary className="justify-between">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-5 w-14" />
              </LayerCard.Secondary>
              <LayerCard.Primary className="gap-3">
                <Skeleton className="h-2.5 w-full" />
                <div className="grid grid-cols-2 gap-2">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="ml-auto h-4 w-24" />
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="ml-auto h-4 w-20" />
                </div>
              </LayerCard.Primary>
            </LayerCard>
          ))}
        </div>
      ) : filesystems.length === 0 ? (
        <Empty
          icon={<HardDriveIcon aria-hidden />}
          title="Live disk usage unavailable"
          description="Live disk usage is only available while the sandbox is running."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filesystems.map((fs) => {
            const clampedPct = Math.min(100, Math.max(0, fs.usedPct));
            return (
              <LayerCard key={fs.mount}>
                <LayerCard.Secondary className="justify-between">
                  <h2 className="flex items-center gap-2 font-mono text-sm font-semibold text-foreground">
                    <HardDriveIcon className="size-4 text-primary" aria-hidden />
                    {fs.mount}
                  </h2>
                  <Badge variant={getDiskBadgeVariant(fs.level)} className="uppercase">
                    {fs.level}
                  </Badge>
                </LayerCard.Secondary>

                <LayerCard.Primary className="gap-3">
                  <Meter
                    value={clampedPct}
                    min={0}
                    max={100}
                    variant={getDiskMeterVariant(fs.level)}
                    label="Capacity"
                    customValue={`${fs.usedPct.toFixed(1)}%`}
                  />

                  <div className="grid grid-cols-2 gap-2 font-mono text-xs text-muted-foreground tabular-nums">
                    <div>
                      Used:{' '}
                      <span className="text-foreground">
                        {formatBytes(fs.usedBytes)} ({fs.usedPct.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="text-right">
                      Free: <span className="text-foreground">{formatBytes(fs.availableBytes)}</span>
                    </div>
                    <div>
                      Total: <span className="text-foreground">{formatBytes(fs.sizeBytes)}</span>
                    </div>
                    <div className="text-right">
                      Inodes: <span className="text-foreground">{fs.inodesUsedPct.toFixed(1)}%</span>
                    </div>
                  </div>
                </LayerCard.Primary>
              </LayerCard>
            );
          })}
        </div>
      )}

      {vm.storage && (
        <LayerCard>
          <LayerCard.Secondary>
            <h2 className="text-xs font-semibold text-foreground">Storage Volume Metadata</h2>
          </LayerCard.Secondary>
          <LayerCard.Primary>
            <dl className="grid grid-cols-2 gap-3 font-mono text-xs sm:grid-cols-4">
              <div>
                <dt className="text-muted-foreground">Mount</dt>
                <dd className="mt-0.5 text-foreground">{vm.storage.mountPath}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Size</dt>
                <dd className="mt-0.5 text-foreground tabular-nums">{vm.storage.sizeGiB} GiB</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Persistent</dt>
                <dd className="mt-0.5 text-foreground">{vm.storage.persistent ? 'Yes' : 'No'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Synced</dt>
                <dd className="mt-0.5 text-foreground">{vm.storage.synced ? 'Yes' : 'No'}</dd>
              </div>
            </dl>
          </LayerCard.Primary>
        </LayerCard>
      )}
    </div>
  );
}
