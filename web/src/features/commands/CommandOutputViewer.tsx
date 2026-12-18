import {
  ArrowsClockwiseIcon,
  CheckIcon,
  CopyIcon,
  HardDrivesIcon,
  PushPinIcon,
  StopIcon,
  TerminalWindowIcon,
} from '@phosphor-icons/react';
import { formatTargetStatusLabel, JobStatusBadge } from '@/components/app/StatusBadges';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Alert } from '@/components/ui/alert';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { ClipboardText } from '@/components/ui/clipboard-text';
import { Empty } from '@/components/ui/empty';
import { LayerCard } from '@/components/ui/layer-card';
import { Loader } from '@/components/ui/loader';
import { ScrollArea } from '@/components/ui/scroll-area';
import { stripAnsi } from '@/lib/ansi';
import { formatRelativeTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { vmKey } from '@/lib/validators';
import type { CommandJob, CommandJobTarget } from '@/types/instabox';

export type TargetStatusFilter = 'all' | 'active' | 'failed' | 'succeeded' | 'skipped';

const TARGET_STATUS_FILTERS: ReadonlyArray<{ value: TargetStatusFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Running' },
  { value: 'failed', label: 'Failed' },
  { value: 'succeeded', label: 'Succeeded' },
  { value: 'skipped', label: 'Skipped' },
];

export interface CommandOutputViewerProps {
  viewedJob: CommandJob | null;
  streamLoading: boolean;
  filteredTargets: CommandJobTarget[];
  targetStatusFilter: TargetStatusFilter;
  onTargetStatusFilterChange: (filter: TargetStatusFilter) => void;
  expandedKeys: string[];
  onExpandedKeysChange: (keys: string[]) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
  cancellingJob: boolean;
  cancellingTargetKey: string | null;
  copiedTargetKey: string | null;
  onCancelJob: () => void;
  onCancelTarget: (target: CommandJobTarget) => void;
  onTogglePin: (jobId: string, pinned: boolean) => void;
  onCopyOutput: (target: CommandJobTarget) => void;
}

export function CommandOutputViewer({
  viewedJob,
  streamLoading,
  filteredTargets,
  targetStatusFilter,
  onTargetStatusFilterChange,
  expandedKeys,
  onExpandedKeysChange,
  onExpandAll,
  onCollapseAll,
  cancellingJob,
  cancellingTargetKey,
  copiedTargetKey,
  onCancelJob,
  onCancelTarget,
  onTogglePin,
  onCopyOutput,
}: CommandOutputViewerProps) {
  if (!viewedJob) {
    return (
      <LayerCard className="h-full">
        <LayerCard.Secondary>
          <h2 className="text-sm font-semibold text-foreground">Live Output</h2>
        </LayerCard.Secondary>
        <LayerCard.Primary className="flex min-h-[360px] flex-1 items-center justify-center">
          {streamLoading ? (
            <div className="flex flex-col items-center gap-2.5 text-xs text-muted-foreground">
              <Loader size="lg" label="Connecting to command output stream" className="text-primary" />
              <span>Connecting to command output stream...</span>
            </div>
          ) : (
            <Empty
              icon={<TerminalWindowIcon aria-hidden />}
              title="No command selected"
              description="Select a command run from history or execute a new command to inspect live output."
              className="ring-0"
            />
          )}
        </LayerCard.Primary>
      </LayerCard>
    );
  }

  return (
    <LayerCard className="h-full">
      <LayerCard.Secondary className="flex-wrap justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h2 className="sr-only">Command Output</h2>
          <JobStatusBadge status={viewedJob.status} />
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {viewedJob.succeededCount}/{viewedJob.totalTargets} succeeded
            {viewedJob.failedCount > 0 ? ` · ${viewedJob.failedCount} failed` : ''}
            {viewedJob.skippedCount > 0 ? ` · ${viewedJob.skippedCount} skipped` : ''}
          </span>
          <span className="text-xs text-muted-foreground">
            {formatRelativeTime(viewedJob.startedAt)}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {viewedJob.status === 'running' && (
            <Button
              variant="destructive"
              size="xs"
              loading={cancellingJob}
              icon={<StopIcon aria-hidden />}
              onClick={onCancelJob}
            >
              Cancel All
            </Button>
          )}
          <Button
            variant="secondary"
            size="xs"
            aria-pressed={viewedJob.pinned}
            icon={
              <PushPinIcon
                weight={viewedJob.pinned ? 'fill' : 'regular'}
                className={cn(viewedJob.pinned && 'text-warning-tint-foreground')}
                aria-hidden
              />
            }
            onClick={() => onTogglePin(viewedJob.id, viewedJob.pinned)}
          >
            {viewedJob.pinned ? 'Pinned' : 'Pin'}
          </Button>
        </div>
      </LayerCard.Secondary>

      <LayerCard.Primary className="flex-1 gap-3">
        <ClipboardText text={viewedJob.cmd} copyLabel="Copy executed command" />

        {viewedJob.status === 'running' && (
          <Banner
            variant="default"
            size="sm"
            icon={<ArrowsClockwiseIcon className="animate-spin" aria-hidden />}
          >
            Running in background on server — closing or refreshing this page will not interrupt
            execution.
          </Banner>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
          <div
            role="group"
            aria-label="Filter targets by status"
            className="flex flex-wrap items-center gap-1"
          >
            {TARGET_STATUS_FILTERS.map(({ value, label }) => {
              const active = targetStatusFilter === value;
              return (
                <Button
                  key={value}
                  variant={active ? 'secondary' : 'ghost'}
                  size="xs"
                  aria-pressed={active}
                  onClick={() => onTargetStatusFilterChange(value)}
                  className={cn(
                    active && 'bg-info-tint text-info-tint-foreground ring-info/30',
                  )}
                >
                  {label}
                </Button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            <Button variant="secondary" size="xs" onClick={onExpandAll}>
              Expand All
            </Button>
            <Button variant="secondary" size="xs" onClick={onCollapseAll}>
              Collapse All
            </Button>
          </div>
        </div>

        {filteredTargets.length === 0 ? (
          <Empty
            icon={<HardDrivesIcon aria-hidden />}
            title="No matching target VMs"
            description="No target VMs match the selected status filter."
            className="py-8 ring-0"
          />
        ) : (
          <ScrollArea className="max-h-[600px] flex-1" viewportClassName="max-h-[600px] pr-2">
            <Accordion
              multiple
              value={expandedKeys}
              onValueChange={(next) => onExpandedKeysChange(next as string[])}
              className="space-y-2.5"
            >
              {filteredTargets.map((t) => {
                const key = vmKey(t.accountId, t.machineId);
                const isActive =
                  t.status === 'queued' || t.status === 'waking' || t.status === 'running';
                const cleanStdout = stripAnsi(t.stdout ?? '');
                const cleanStderr = stripAnsi(t.stderr ?? '');

                return (
                  <AccordionItem
                    key={key}
                    value={key}
                    className="overflow-hidden rounded-lg border border-border bg-card"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-elevated px-3">
                      <div className="min-w-0 flex-1">
                        <AccordionTrigger className="py-2.5 text-xs hover:text-foreground [&_[data-slot=badge]_svg]:size-3 [&_[data-slot=badge]_svg]:text-current">
                          <span className="flex min-w-0 flex-wrap items-center gap-2">
                            <span className="truncate font-semibold text-foreground">
                              {t.machineName}
                            </span>
                            <span className="truncate text-[11px] font-normal text-muted-foreground">
                              {t.accountName}
                            </span>
                            <JobStatusBadge status={t.status} label={formatTargetStatusLabel(t)} />
                          </span>
                        </AccordionTrigger>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5 py-2">
                        {isActive && (
                          <Button
                            variant="secondary-destructive"
                            size="xs"
                            loading={cancellingTargetKey === key}
                            icon={<StopIcon aria-hidden />}
                            onClick={() => onCancelTarget(t)}
                            title="Stop command on this VM only"
                          >
                            Stop
                          </Button>
                        )}
                        <Button
                          variant="secondary"
                          size="xs"
                          icon={
                            copiedTargetKey === key ? (
                              <CheckIcon className="text-success-tint-foreground" aria-hidden />
                            ) : (
                              <CopyIcon aria-hidden />
                            )
                          }
                          onClick={() => onCopyOutput(t)}
                        >
                          {copiedTargetKey === key ? 'Copied' : 'Copy'}
                        </Button>
                      </div>
                    </div>

                    <AccordionContent className="border-t border-border [&>div]:p-0">
                      <div className="space-y-2.5 bg-card p-3">
                        {t.error && <Alert variant="destructive">{t.error}</Alert>}

                        {(cleanStdout || cleanStderr || !t.error) && (
                          <div className="space-y-2 rounded-md bg-contrast p-3 font-mono text-xs leading-relaxed text-background">
                            {cleanStdout && (
                              <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words text-background">
                                {cleanStdout}
                              </pre>
                            )}

                            {cleanStderr && (
                              <div
                                className={cn(
                                  cleanStdout && 'border-t border-background/20 pt-2',
                                )}
                              >
                                <div className="mb-1">
                                  <span className="inline-block rounded bg-destructive px-1.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase text-destructive-foreground">
                                    stderr
                                  </span>
                                </div>
                                <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words text-background/90">
                                  {cleanStderr}
                                </pre>
                              </div>
                            )}

                            {!cleanStdout && !cleanStderr && !t.error && (
                              <div className="text-background/60">
                                {isActive ? 'Waiting for command output...' : '(no output)'}
                              </div>
                            )}
                          </div>
                        )}

                        {t.truncated && (
                          <Banner variant="alert" size="sm">
                            Output exceeded buffer limit and was truncated.
                          </Banner>
                        )}
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                );
              })}
            </Accordion>
          </ScrollArea>
        )}
      </LayerCard.Primary>
    </LayerCard>
  );
}
