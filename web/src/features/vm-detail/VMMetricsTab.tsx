import { ChartLineIcon } from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ButtonGroup } from '@/components/ui/button-group';
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart';
import { Empty } from '@/components/ui/empty';
import { LayerCard } from '@/components/ui/layer-card';
import { Skeleton } from '@/components/ui/skeleton';
import { api, ApiError } from '@/lib/api';
import { formatShortClock } from '@/lib/format';
import { queryKeys } from '@/lib/queryKeys';
import type { MachineMetricSample } from '@/types/instabox';

export const METRIC_TIME_RANGES = ['15m', '1h', '6h', '24h'] as const;
export type MetricTimeRange = (typeof METRIC_TIME_RANGES)[number];

const CHART_MARGIN = { top: 4, right: 12, bottom: 0, left: 0 };
const X_AXIS_PADDING = { left: 4, right: 8 };

const CPU_CHART_CONFIG = {
  cpuPct: {
    label: 'CPU %',
    color: 'var(--color-chart-1, var(--chart-1))',
  },
} satisfies ChartConfig;

const MEM_CHART_CONFIG = {
  memGiB: {
    label: 'Memory (GiB)',
    color: 'var(--color-chart-3, var(--chart-3))',
  },
} satisfies ChartConfig;

const NET_CHART_CONFIG = {
  netInKB: {
    label: 'In (KiB/s)',
    color: 'var(--color-chart-2, var(--chart-2))',
  },
  netOutKB: {
    label: 'Out (KiB/s)',
    color: 'var(--color-chart-1, var(--chart-1))',
  },
} satisfies ChartConfig;

const DISK_IO_CHART_CONFIG = {
  diskReadKB: {
    label: 'Read (KiB/s)',
    color: 'var(--color-chart-4, var(--chart-4))',
  },
  diskWriteKB: {
    label: 'Write (KiB/s)',
    color: 'var(--color-chart-5, var(--chart-5))',
  },
} satisfies ChartConfig;

const GPU_CHART_CONFIG = {
  gpuPct: {
    label: 'GPU %',
    color: 'var(--color-chart-1, var(--chart-1))',
  },
  gpuMemGiB: {
    label: 'VRAM (GiB)',
    color: 'var(--color-chart-2, var(--chart-2))',
  },
} satisfies ChartConfig;

function mapSamples(samples: MachineMetricSample[]) {
  return samples.map((s) => ({
    time: formatShortClock(s.timestamp),
    cpuPct: Number(s.cpuUsedPct.toFixed(1)),
    memGiB: Number((s.memUsed / (1024 * 1024 * 1024)).toFixed(2)),
    memTotalGiB: Number((s.memTotal / (1024 * 1024 * 1024)).toFixed(2)),
    netInKB: Number((s.netInBytesPerSec / 1024).toFixed(1)),
    netOutKB: Number((s.netOutBytesPerSec / 1024).toFixed(1)),
    diskReadKB: Number((s.diskReadBytesPerSec / 1024).toFixed(1)),
    diskWriteKB: Number((s.diskWriteBytesPerSec / 1024).toFixed(1)),
    gpuPct: Number((s.gpuUsedPct ?? 0).toFixed(1)),
    gpuMemGiB: Number(((s.gpuMemUsed ?? 0) / (1024 * 1024 * 1024)).toFixed(2)),
  }));
}

export function VMMetricsTab({
  accountId,
  machineId,
}: {
  accountId: string;
  machineId: string;
}) {
  const queryClient = useQueryClient();
  const [since, setSince] = useState<MetricTimeRange>('1h');

  const query = useQuery({
    queryKey: queryKeys.vmMetrics(accountId, machineId, since),
    queryFn: async () => {
      const res = await api.getVMMetrics(accountId, machineId, since);
      if (res.disk) {
        queryClient.setQueryData(queryKeys.vmDisk(accountId, machineId), res.disk);
      }
      return res;
    },
    enabled: Boolean(accountId && machineId),
  });

  const samples = query.data?.metrics ?? [];
  const data = useMemo(() => mapSamples(samples), [samples]);
  const hasGPU = useMemo(() => samples.some((s) => (s.gpuCount ?? 0) > 0), [samples]);
  const latest = data.length > 0 ? data[data.length - 1] : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">30-second host telemetry samples</span>
        <ButtonGroup aria-label="Metrics time range">
          {METRIC_TIME_RANGES.map((range) => (
            <Button
              key={range}
              size="xs"
              variant={since === range ? 'primary' : 'secondary'}
              aria-pressed={since === range}
              className="font-mono"
              onClick={() => setSince(range)}
            >
              {range}
            </Button>
          ))}
        </ButtonGroup>
      </div>

      {query.isPending ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <LayerCard key={index}>
              <LayerCard.Secondary className="justify-between">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-4 w-16" />
              </LayerCard.Secondary>
              <LayerCard.Primary>
                <Skeleton className="h-52 w-full" />
              </LayerCard.Primary>
            </LayerCard>
          ))}
        </div>
      ) : query.isError ? (
        <Alert variant="destructive" title="Failed to load metrics">
          {query.error instanceof ApiError ? query.error.message : 'Unable to fetch telemetry samples.'}
        </Alert>
      ) : !latest ? (
        <Empty
          icon={<ChartLineIcon aria-hidden />}
          title="No metric samples recorded"
          description="No metric samples recorded in this window (samples are collected every 30s while the sandbox is running)."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* CPU % */}
          <LayerCard>
            <LayerCard.Secondary className="justify-between">
              <h2 className="text-xs font-semibold text-foreground">CPU Utilization (%)</h2>
              <span className="font-mono text-xs text-foreground tabular-nums">{latest.cpuPct}%</span>
            </LayerCard.Secondary>
            <LayerCard.Primary>
              <ChartContainer config={CPU_CHART_CONFIG} className="aspect-auto h-52 w-full">
                <AreaChart data={data} margin={CHART_MARGIN}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="time" tick={{ fontSize: 10 }} minTickGap={24} padding={X_AXIS_PADDING} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} width={34} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Area
                    type="monotone"
                    dataKey="cpuPct"
                    name="CPU %"
                    stroke="var(--color-cpuPct)"
                    fill="var(--color-cpuPct)"
                    fillOpacity={0.18}
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ChartContainer>
            </LayerCard.Primary>
          </LayerCard>

          {/* Memory GiB */}
          <LayerCard>
            <LayerCard.Secondary className="justify-between">
              <h2 className="text-xs font-semibold text-foreground">Memory Usage (GiB)</h2>
              <span className="font-mono text-xs text-foreground tabular-nums">
                {latest.memGiB} / {latest.memTotalGiB} GiB
              </span>
            </LayerCard.Secondary>
            <LayerCard.Primary>
              <ChartContainer config={MEM_CHART_CONFIG} className="aspect-auto h-52 w-full">
                <AreaChart data={data} margin={CHART_MARGIN}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="time" tick={{ fontSize: 10 }} minTickGap={24} padding={X_AXIS_PADDING} />
                  <YAxis
                    domain={[0, Math.max(1, Math.ceil(latest.memTotalGiB))]}
                    tick={{ fontSize: 10 }}
                    width={34}
                  />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Area
                    type="monotone"
                    dataKey="memGiB"
                    name="Memory (GiB)"
                    stroke="var(--color-memGiB)"
                    fill="var(--color-memGiB)"
                    fillOpacity={0.18}
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ChartContainer>
            </LayerCard.Primary>
          </LayerCard>

          {/* Network I/O */}
          <LayerCard>
            <LayerCard.Secondary className="justify-between">
              <h2 className="text-xs font-semibold text-foreground">Network I/O (KiB/s)</h2>
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                In {latest.netInKB} · Out {latest.netOutKB} KiB/s
              </span>
            </LayerCard.Secondary>
            <LayerCard.Primary>
              <ChartContainer config={NET_CHART_CONFIG} className="aspect-auto h-52 w-full">
                <AreaChart data={data} margin={CHART_MARGIN}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="time" tick={{ fontSize: 10 }} minTickGap={24} padding={X_AXIS_PADDING} />
                  <YAxis tick={{ fontSize: 10 }} width={40} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <ChartLegend content={<ChartLegendContent />} />
                  <Area
                    type="monotone"
                    dataKey="netInKB"
                    name="In (KiB/s)"
                    stroke="var(--color-netInKB)"
                    fill="var(--color-netInKB)"
                    fillOpacity={0.14}
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="netOutKB"
                    name="Out (KiB/s)"
                    stroke="var(--color-netOutKB)"
                    fill="var(--color-netOutKB)"
                    fillOpacity={0.14}
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ChartContainer>
            </LayerCard.Primary>
          </LayerCard>

          {/* Disk I/O */}
          <LayerCard>
            <LayerCard.Secondary className="justify-between">
              <h2 className="text-xs font-semibold text-foreground">Disk I/O (KiB/s)</h2>
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                R {latest.diskReadKB} · W {latest.diskWriteKB} KiB/s
              </span>
            </LayerCard.Secondary>
            <LayerCard.Primary>
              <ChartContainer config={DISK_IO_CHART_CONFIG} className="aspect-auto h-52 w-full">
                <AreaChart data={data} margin={CHART_MARGIN}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="time" tick={{ fontSize: 10 }} minTickGap={24} padding={X_AXIS_PADDING} />
                  <YAxis tick={{ fontSize: 10 }} width={40} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <ChartLegend content={<ChartLegendContent />} />
                  <Area
                    type="monotone"
                    dataKey="diskReadKB"
                    name="Read (KiB/s)"
                    stroke="var(--color-diskReadKB)"
                    fill="var(--color-diskReadKB)"
                    fillOpacity={0.14}
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="diskWriteKB"
                    name="Write (KiB/s)"
                    stroke="var(--color-diskWriteKB)"
                    fill="var(--color-diskWriteKB)"
                    fillOpacity={0.14}
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ChartContainer>
            </LayerCard.Primary>
          </LayerCard>

          {/* Optional GPU Chart */}
          {hasGPU && (
            <LayerCard className="lg:col-span-2">
              <LayerCard.Secondary className="justify-between">
                <h2 className="text-xs font-semibold text-foreground">
                  GPU Utilization (%) &amp; VRAM (GiB)
                </h2>
                <span className="font-mono text-xs text-foreground tabular-nums">
                  {latest.gpuPct}% · {latest.gpuMemGiB} GiB VRAM
                </span>
              </LayerCard.Secondary>
              <LayerCard.Primary>
                <ChartContainer config={GPU_CHART_CONFIG} className="aspect-auto h-52 w-full">
                  <AreaChart data={data} margin={CHART_MARGIN}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="time" tick={{ fontSize: 10 }} minTickGap={24} padding={X_AXIS_PADDING} />
                    <YAxis tick={{ fontSize: 10 }} width={36} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <ChartLegend content={<ChartLegendContent />} />
                    <Area
                      type="monotone"
                      dataKey="gpuPct"
                      name="GPU %"
                      stroke="var(--color-gpuPct)"
                      fill="var(--color-gpuPct)"
                      fillOpacity={0.18}
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                    <Area
                      type="monotone"
                      dataKey="gpuMemGiB"
                      name="VRAM (GiB)"
                      stroke="var(--color-gpuMemGiB)"
                      fill="var(--color-gpuMemGiB)"
                      fillOpacity={0.12}
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ChartContainer>
              </LayerCard.Primary>
            </LayerCard>
          )}
        </div>
      )}
    </div>
  );
}
