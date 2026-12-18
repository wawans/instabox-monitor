import {
  ArrowCounterClockwiseIcon,
  ArrowsClockwiseIcon,
  BookmarkSimpleIcon,
  ClockCounterClockwiseIcon,
  ClockIcon,
  HardDrivesIcon,
  MagnifyingGlassIcon,
  PushPinIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { JobStatusBadge } from '@/components/app/StatusBadges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Empty } from '@/components/ui/empty';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { LayerCard } from '@/components/ui/layer-card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatRelativeTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { CommandJob, CommandJobTarget, SavedCommandSummary } from '@/types/instabox';

export type HistoryTab = 'runs' | 'saved';

export interface ReRunItem {
  cmd: string;
  cwd?: string;
  timeoutSeconds: number;
  wakeBeforeRun: boolean;
  envNames?: string[];
  targets?: CommandJobTarget[];
}

export interface CommandHistoryPanelProps {
  historyTab: HistoryTab;
  onHistoryTabChange: (tab: HistoryTab) => void;
  historySearch: string;
  onHistorySearchChange: (value: string) => void;
  runs: CommandJob[];
  savedCommands: SavedCommandSummary[];
  selectedJobId: string;
  isLoading: boolean;
  onRefresh: () => void;
  onSelectJob: (jobId: string) => void;
  onReRun: (item: ReRunItem, mode: 'same' | 'new') => void;
  onTogglePin: (jobId: string, pinned: boolean) => void;
  onDeleteJob: (jobId: string) => void;
}

export function CommandHistoryPanel({
  historyTab,
  onHistoryTabChange,
  historySearch,
  onHistorySearchChange,
  runs,
  savedCommands,
  selectedJobId,
  isLoading,
  onRefresh,
  onSelectJob,
  onReRun,
  onTogglePin,
  onDeleteJob,
}: CommandHistoryPanelProps) {
  return (
    <Tabs
      value={historyTab}
      onValueChange={(value) => onHistoryTabChange(value as HistoryTab)}
      className="h-full gap-0"
    >
      <LayerCard className="h-full">
        <LayerCard.Secondary className="flex-wrap justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="sr-only">Command History</h2>
            <TabsList size="sm">
              <TabsTrigger value="runs">
                <ClockCounterClockwiseIcon aria-hidden />
                Runs ({runs.length})
              </TabsTrigger>
              <TabsTrigger value="saved">
                <BookmarkSimpleIcon aria-hidden />
                Saved / Pinned ({savedCommands.length})
              </TabsTrigger>
            </TabsList>
          </div>

          <Button
            variant="ghost"
            size="xs"
            shape="square"
            onClick={onRefresh}
            aria-label="Refresh command history"
            title="Refresh history"
          >
            <ArrowsClockwiseIcon className={cn(isLoading && 'animate-spin')} aria-hidden />
          </Button>
        </LayerCard.Secondary>

        <LayerCard.Primary className="flex-1 gap-0 p-0">
          <div className="border-b border-border px-3 py-2.5">
            <InputGroup>
              <InputGroupAddon>
                <MagnifyingGlassIcon aria-hidden />
              </InputGroupAddon>
              <InputGroupInput
                size="sm"
                type="text"
                value={historySearch}
                onChange={(e) => onHistorySearchChange(e.target.value)}
                placeholder="Search command, cwd, or VM..."
                aria-label="Search command history"
              />
            </InputGroup>
          </div>

          <TabsContent value="runs" className="flex-1">
            {runs.length === 0 ? (
              <Empty
                icon={<ClockCounterClockwiseIcon aria-hidden />}
                title="No command runs yet"
                description="Run a command above to see live output and history."
                className="py-10 ring-0"
              />
            ) : (
              <ScrollArea className="max-h-[580px]" viewportClassName="max-h-[580px]">
                <div className="divide-y divide-border">
                  {runs.map((job) => {
                    const active = selectedJobId === job.id;
                    const targetCount = job.targets?.length ?? job.totalTargets;

                    return (
                      <div
                        key={job.id}
                        className={cn(
                          'p-3 transition-colors',
                          active ? 'bg-info-tint/50' : 'hover:bg-accent/50',
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectJob(job.id)}
                          aria-pressed={active}
                          className="block w-full cursor-pointer text-left outline-none focus-visible:ring-[1.5px] focus-visible:ring-ring/50"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <code className="line-clamp-2 break-all font-mono text-xs font-semibold text-foreground">
                              {job.cmd}
                            </code>
                            <JobStatusBadge status={job.status} />
                          </div>

                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                            <span className="font-mono tabular-nums">
                              {job.succeededCount}/{job.totalTargets} ok
                              {job.failedCount > 0 ? ` · ${job.failedCount} fail` : ''}
                              {job.skippedCount > 0 ? ` · ${job.skippedCount} skip` : ''}
                            </span>
                            <span aria-hidden>·</span>
                            <span className="inline-flex items-center gap-1">
                              <ClockIcon className="size-3" aria-hidden />
                              {formatRelativeTime(job.createdAt)}
                            </span>
                            {job.cwd && (
                              <>
                                <span aria-hidden>·</span>
                                <span className="truncate font-mono">{job.cwd}</span>
                              </>
                            )}
                          </div>
                        </button>

                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Button
                              variant="secondary"
                              size="xs"
                              icon={<ArrowCounterClockwiseIcon aria-hidden />}
                              onClick={() => onReRun(job, 'same')}
                              title="Load command & select the same target VMs"
                            >
                              Same VMs ({targetCount})
                            </Button>
                            <Button
                              variant="secondary"
                              size="xs"
                              icon={<HardDrivesIcon aria-hidden />}
                              onClick={() => onReRun(job, 'new')}
                              title="Load command and choose new target VMs"
                            >
                              New VMs
                            </Button>
                          </div>

                          <div className="flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="xs"
                              shape="square"
                              onClick={() => onTogglePin(job.id, job.pinned)}
                              aria-label={job.pinned ? 'Unpin command' : 'Pin command'}
                              aria-pressed={job.pinned}
                              title={job.pinned ? 'Unpin command' : 'Pin command'}
                              className={cn(
                                job.pinned
                                  ? 'text-warning-tint-foreground'
                                  : 'text-muted-foreground hover:text-foreground',
                              )}
                            >
                              <PushPinIcon weight={job.pinned ? 'fill' : 'regular'} aria-hidden />
                            </Button>

                            {job.status !== 'running' && (
                              <Button
                                variant="ghost"
                                size="xs"
                                shape="square"
                                onClick={() => onDeleteJob(job.id)}
                                aria-label="Delete run from history"
                                title="Delete run from history"
                                className="text-muted-foreground hover:bg-destructive-tint hover:text-destructive-tint-foreground"
                              >
                                <TrashIcon aria-hidden />
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </ScrollArea>
            )}
          </TabsContent>

          <TabsContent value="saved" className="flex-1">
            {savedCommands.length === 0 ? (
              <Empty
                icon={<BookmarkSimpleIcon aria-hidden />}
                title="No saved or deduplicated commands yet"
                description="Run or pin commands to reuse them quickly across your fleet."
                className="py-10 ring-0"
              />
            ) : (
              <ScrollArea className="max-h-[580px]" viewportClassName="max-h-[580px]">
                <div className="divide-y divide-border">
                  {savedCommands.map((item) => {
                    const active = selectedJobId === item.latestJobId;

                    return (
                      <div
                        key={`${item.cmd}::${item.cwd ?? ''}`}
                        className={cn(
                          'p-3 transition-colors',
                          active ? 'bg-info-tint/50' : 'hover:bg-accent/50',
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectJob(item.latestJobId)}
                          aria-pressed={active}
                          className="block w-full cursor-pointer text-left outline-none focus-visible:ring-[1.5px] focus-visible:ring-ring/50"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <code className="line-clamp-2 break-all font-mono text-xs font-semibold text-foreground">
                              {item.cmd}
                            </code>
                            <Badge variant="neutral" className="font-mono tabular-nums">
                              {item.runCount}x
                            </Badge>
                          </div>

                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                            <JobStatusBadge
                              status={item.latestStatus}
                              label={`last: ${item.latestStatus}`}
                            />
                            <span>{formatRelativeTime(item.lastRunAt)}</span>
                            {item.cwd && <span className="truncate font-mono">{item.cwd}</span>}
                          </div>
                        </button>

                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Button
                              variant="secondary"
                              size="xs"
                              icon={<ArrowCounterClockwiseIcon aria-hidden />}
                              onClick={() => onReRun(item, 'same')}
                              title="Load command & select the same target VMs"
                            >
                              Same VMs ({item.targets.length})
                            </Button>
                            <Button
                              variant="secondary"
                              size="xs"
                              icon={<HardDrivesIcon aria-hidden />}
                              onClick={() => onReRun(item, 'new')}
                              title="Load command and choose new target VMs"
                            >
                              New VMs
                            </Button>
                          </div>

                          <Button
                            variant="ghost"
                            size="xs"
                            shape="square"
                            onClick={() => onTogglePin(item.latestJobId, item.pinned)}
                            aria-label={item.pinned ? 'Unpin command' : 'Pin command'}
                            aria-pressed={item.pinned}
                            title={item.pinned ? 'Unpin command' : 'Pin command'}
                            className={cn(
                              item.pinned
                                ? 'text-warning-tint-foreground'
                                : 'text-muted-foreground hover:text-foreground',
                            )}
                          >
                            <PushPinIcon weight={item.pinned ? 'fill' : 'regular'} aria-hidden />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </ScrollArea>
            )}
          </TabsContent>
        </LayerCard.Primary>
      </LayerCard>
    </Tabs>
  );
}
