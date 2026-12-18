import { TerminalWindowIcon } from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  PageHeader,
  PageHeaderDescription,
  PageHeaderHeading,
  PageHeaderRow,
  PageHeaderTitle,
} from '@/components/ui/page-header';
import { useAppToast } from '@/hooks/useAppToast';
import { useCommandStream } from '@/hooks/useCommandStream';
import { stripAnsi } from '@/lib/ansi';
import { api, ApiError } from '@/lib/api';
import { queryKeys } from '@/lib/queryKeys';
import { parseEnvsText, vmKey } from '@/lib/validators';
import type { CommandJobTarget, FleetMachine } from '@/types/instabox';
import { CommandComposer } from './CommandComposer';
import {
  CommandHistoryPanel,
  type HistoryTab,
  type ReRunItem,
} from './CommandHistoryPanel';
import {
  CommandOutputViewer,
  type TargetStatusFilter,
} from './CommandOutputViewer';
import { TargetVMPicker, type TargetStateFilter } from './TargetVMPicker';

export function CommandsPage() {
  const queryClient = useQueryClient();
  const toast = useAppToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const composerRef = useRef<HTMLDivElement | null>(null);
  const targetPickerRef = useRef<HTMLDivElement | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Composer state
  const [cmd, setCmd] = useState('sudo apt update -y');
  const [cwd, setCwd] = useState('');
  const [timeoutSeconds, setTimeoutSeconds] = useState(120);
  const [wakeBeforeRun, setWakeBeforeRun] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [envsText, setEnvsText] = useState('');
  const [stdinText, setStdinText] = useState('');
  const [selectedTargets, setSelectedTargets] = useState<Set<string>>(() => new Set());
  const [submitting, setSubmitting] = useState(false);
  const [composerError, setComposerError] = useState('');
  const [reRunNotice, setReRunNotice] = useState<string | null>(null);

  // Target selector filters
  const [targetAccountFilter, setTargetAccountFilter] = useState('all');
  const [targetStateFilter, setTargetStateFilter] = useState<TargetStateFilter>('all');
  const [targetSearch, setTargetSearch] = useState('');

  // History state
  const [historyTab, setHistoryTab] = useState<HistoryTab>('runs');
  const [historySearch, setHistorySearch] = useState('');

  // Active output viewer state
  const [selectedJobId, setSelectedJobId] = useState<string>(() => searchParams.get('job') ?? '');
  const [targetStatusFilter, setTargetStatusFilter] = useState<TargetStatusFilter>('all');
  const [copiedTargetKey, setCopiedTargetKey] = useState<string | null>(null);
  const [cancellingJob, setCancellingJob] = useState(false);
  const [cancellingTargetKey, setCancellingTargetKey] = useState<string | null>(null);

  // Queries
  const fleetQuery = useQuery({
    queryKey: queryKeys.fleet,
    queryFn: api.getFleet,
  });

  const runsQuery = useQuery({
    queryKey: queryKeys.commandRuns(historySearch),
    queryFn: () =>
      api.listCommandJobs({
        view: 'runs',
        q: historySearch.trim() || undefined,
        limit: 60,
      }),
  });

  const savedQuery = useQuery({
    queryKey: queryKeys.commandSaved(historySearch),
    queryFn: () =>
      api.listCommandJobs({
        view: 'saved',
        q: historySearch.trim() || undefined,
        limit: 60,
      }),
  });

  // Detached SSE stream for selected job
  const { viewedJob, streamLoading, expandedKeys, setExpandedKeys, setPinnedLocal } =
    useCommandStream(selectedJobId);

  const machines = fleetQuery.data?.machines ?? [];
  const accounts = fleetQuery.data?.accounts ?? [];
  const runs = runsQuery.data?.jobs ?? [];
  const savedCommands = savedQuery.data?.saved ?? [];

  const machineMap = useMemo(() => {
    const map = new Map<string, FleetMachine>();
    for (const m of machines) {
      map.set(vmKey(m.accountId, m.id), m);
    }
    return map;
  }, [machines]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Apply URL ?targets=accId:vmId,... (e.g. navigated from Fleet or VM Detail)
  const initialTargetsParam = searchParams.get('targets') ?? '';
  useEffect(() => {
    if (!initialTargetsParam) return;
    const keys = initialTargetsParam
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (keys.length > 0) {
      setSelectedTargets(new Set(keys));
    }
  }, [initialTargetsParam]);

  // Respond to external URL ?job= deep-link changes
  const urlJobParam = searchParams.get('job') ?? '';
  useEffect(() => {
    if (urlJobParam && urlJobParam !== selectedJobId) {
      setSelectedJobId(urlJobParam);
      setTargetStatusFilter('all');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlJobParam]);

  // Auto-select most recent active job or latest run if nothing is selected yet
  useEffect(() => {
    if (selectedJobId) return;
    const activeIds = runsQuery.data?.activeJobIds ?? [];
    if (activeIds.length > 0) {
      setSelectedJobId(activeIds[0]);
      return;
    }
    const nextRuns = runsQuery.data?.jobs ?? [];
    if (nextRuns.length > 0) {
      setSelectedJobId(nextRuns[0].id);
    }
  }, [selectedJobId, runsQuery.data]);

  const selectJob = useCallback(
    (jobId: string) => {
      setSelectedJobId(jobId);
      setTargetStatusFilter('all');
      const next = new URLSearchParams(searchParams);
      if (jobId) next.set('job', jobId);
      else next.delete('job');
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  // Filter target picker machines
  const filteredPickerMachines = useMemo(() => {
    const q = targetSearch.trim().toLowerCase();
    return machines.filter((m) => {
      if (targetAccountFilter !== 'all' && m.accountId !== targetAccountFilter) return false;
      if (targetStateFilter !== 'all' && m.state !== targetStateFilter) return false;
      if (q) {
        const hay = `${m.name} ${m.id} ${m.accountName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [machines, targetAccountFilter, targetStateFilter, targetSearch]);

  const selectedSummary = useMemo(() => {
    let total = 0;
    let running = 0;
    let wakeable = 0;
    let unavailable = 0;
    for (const key of selectedTargets) {
      total++;
      const m = machineMap.get(key);
      if (!m || !m.canWrite) {
        unavailable++;
        continue;
      }
      if (m.state === 'running') running++;
      else if (m.state === 'stopped' || m.state === 'suspended') wakeable++;
    }
    return { total, running, wakeable, unavailable };
  }, [selectedTargets, machineMap]);

  const toggleTarget = (key: string) => {
    setSelectedTargets((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectAllRunning = () => {
    const next = new Set<string>();
    for (const m of filteredPickerMachines) {
      if (m.canWrite && m.state === 'running') next.add(vmKey(m.accountId, m.id));
    }
    setSelectedTargets(next);
    setReRunNotice(null);
  };

  const selectAllFiltered = () => {
    const next = new Set<string>();
    for (const m of filteredPickerMachines) {
      if (m.canWrite) next.add(vmKey(m.accountId, m.id));
    }
    setSelectedTargets(next);
    setReRunNotice(null);
  };

  const handleRunCommand = async () => {
    setComposerError('');
    const trimmedCmd = cmd.trim();
    if (!trimmedCmd) {
      setComposerError('Please enter a shell command to run.');
      return;
    }
    if (selectedTargets.size === 0) {
      setComposerError('Select at least one target VM.');
      return;
    }

    let parsedEnvs: Record<string, string> | undefined;
    if (envsText.trim()) {
      const res = parseEnvsText(envsText);
      if (res.error) {
        setComposerError(res.error);
        return;
      }
      if (Object.keys(res.envs).length > 0) {
        parsedEnvs = res.envs;
      }
    }

    const targets = Array.from(selectedTargets).map((key) => {
      const idx = key.indexOf(':');
      return { accountId: key.slice(0, idx), machineId: key.slice(idx + 1) };
    });

    setSubmitting(true);
    try {
      const job = await api.createCommandJob({
        cmd: trimmedCmd,
        cwd: cwd.trim() || undefined,
        envs: parsedEnvs,
        stdin: stdinText || undefined,
        timeoutSeconds,
        wakeBeforeRun,
        targets,
      });
      setReRunNotice(null);
      selectJob(job.id);
      await queryClient.invalidateQueries({ queryKey: queryKeys.commands });
      toast.success(
        'Command started',
        `Running on ${targets.length} VM${targets.length === 1 ? '' : 's'}`,
      );
    } catch (err) {
      setComposerError(err instanceof ApiError ? err.message : 'Failed to start command execution');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReRun = (item: ReRunItem, mode: 'same' | 'new') => {
    setCmd(item.cmd);
    setCwd(item.cwd ?? '');
    setTimeoutSeconds(item.timeoutSeconds || 120);
    setWakeBeforeRun(item.wakeBeforeRun);
    setComposerError('');

    if (item.envNames && item.envNames.length > 0) {
      setShowAdvanced(true);
      setEnvsText(item.envNames.map((k) => `${k}=`).join('\n'));
    }

    if (mode === 'same') {
      const next = new Set<string>();
      const warnings: string[] = [];
      for (const t of item.targets ?? []) {
        const key = vmKey(t.accountId, t.machineId);
        const live = machineMap.get(key);
        if (!live) {
          warnings.push(`${t.machineName || t.machineId} (no longer in fleet)`);
          continue;
        }
        if (!live.canWrite) {
          warnings.push(`${live.name} (account disabled or read-only)`);
          continue;
        }
        next.add(key);
      }
      setSelectedTargets(next);
      if (warnings.length > 0) {
        setReRunNotice(`Excluded unavailable targets from previous run: ${warnings.join(', ')}`);
      } else {
        setReRunNotice(
          `Loaded ${next.size} target VM${next.size === 1 ? '' : 's'} from previous run. Review and click Run when ready.`,
        );
      }
      composerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      setSelectedTargets(new Set());
      setReRunNotice('Command loaded into composer — pick your new target VM(s) below.');
      targetPickerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleTogglePin = async (jobId: string, pinned: boolean) => {
    try {
      await api.pinCommandJob(jobId, !pinned);
      if (viewedJob?.id === jobId) {
        setPinnedLocal(!pinned);
      }
      await queryClient.invalidateQueries({ queryKey: queryKeys.commands });
      toast.success(!pinned ? 'Command pinned' : 'Command unpinned');
    } catch (err) {
      toast.error(
        'Pin update failed',
        err instanceof ApiError ? err.message : 'Unable to update pin status',
      );
    }
  };

  const handleDeleteJob = async (jobId: string) => {
    try {
      await api.deleteCommandJob(jobId);
      if (selectedJobId === jobId) {
        selectJob('');
      }
      await queryClient.invalidateQueries({ queryKey: queryKeys.commands });
      toast.success('History entry deleted');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to delete history entry';
      setComposerError(msg);
      toast.error('Delete failed', msg);
    }
  };

  const handleCancelJob = async () => {
    if (!viewedJob) return;
    setCancellingJob(true);
    try {
      await api.cancelCommandJob(viewedJob.id);
      toast.info('Cancellation requested', 'Stopping all active target executions');
      await queryClient.invalidateQueries({ queryKey: queryKeys.commands });
    } catch {
      // ignore if already finished
    } finally {
      setCancellingJob(false);
    }
  };

  const handleCancelTarget = async (target: CommandJobTarget) => {
    if (!viewedJob) return;
    const key = vmKey(target.accountId, target.machineId);
    setCancellingTargetKey(key);
    try {
      await api.cancelCommandTarget(viewedJob.id, target.accountId, target.machineId);
      toast.info('Stop requested', `Stopping command on ${target.machineName}`);
    } catch {
      // ignore if already finished
    } finally {
      setCancellingTargetKey(null);
    }
  };

  const filteredViewedTargets = useMemo(() => {
    const list = viewedJob?.targets ?? [];
    return list.filter((t) => {
      switch (targetStatusFilter) {
        case 'active':
          return t.status === 'queued' || t.status === 'waking' || t.status === 'running';
        case 'failed':
          return t.status === 'failed' || t.status === 'cancelled';
        case 'succeeded':
          return t.status === 'succeeded';
        case 'skipped':
          return t.status === 'skipped';
        default:
          return true;
      }
    });
  }, [viewedJob, targetStatusFilter]);

  const handleExpandAll = () => {
    setExpandedKeys((viewedJob?.targets ?? []).map((t) => vmKey(t.accountId, t.machineId)));
  };

  const handleCollapseAll = () => {
    setExpandedKeys([]);
  };

  const handleCopyOutput = (target: CommandJobTarget) => {
    const key = vmKey(target.accountId, target.machineId);
    const combined = [stripAnsi(target.stdout ?? ''), stripAnsi(target.stderr ?? '')]
      .filter(Boolean)
      .join('\n');
    const payload = combined || target.error || '';
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(payload).catch(() => {});
    }
    setCopiedTargetKey(key);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => {
      setCopiedTargetKey((prev) => (prev === key ? null : prev));
    }, 1500);
  };

  const handleRefreshHistory = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.commands });
  };

  const historyLoading = runsQuery.isFetching || savedQuery.isFetching;

  return (
    <div className="space-y-4">
      <PageHeader>
        <PageHeaderRow>
          <PageHeaderHeading>
            <PageHeaderTitle>
              <TerminalWindowIcon className="size-5 text-primary" aria-hidden />
              Shell Commands
            </PageHeaderTitle>
            <PageHeaderDescription>
              Execute shell commands on one or multiple VMs simultaneously with live background
              streaming and reusable history.
            </PageHeaderDescription>
          </PageHeaderHeading>
        </PageHeaderRow>
      </PageHeader>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <CommandComposer
            containerRef={composerRef}
            cmd={cmd}
            onCmdChange={setCmd}
            cwd={cwd}
            onCwdChange={setCwd}
            timeoutSeconds={timeoutSeconds}
            onTimeoutSecondsChange={setTimeoutSeconds}
            wakeBeforeRun={wakeBeforeRun}
            onWakeBeforeRunChange={setWakeBeforeRun}
            showAdvanced={showAdvanced}
            onShowAdvancedChange={setShowAdvanced}
            envsText={envsText}
            onEnvsTextChange={setEnvsText}
            stdinText={stdinText}
            onStdinTextChange={setStdinText}
            reRunNotice={reRunNotice}
            onDismissReRunNotice={() => setReRunNotice(null)}
            composerError={composerError}
            selectedCount={selectedTargets.size}
            selectedSummary={selectedSummary}
            submitting={submitting}
            onSubmit={() => void handleRunCommand()}
          />
        </div>

        <div className="lg:col-span-6">
          <TargetVMPicker
            containerRef={targetPickerRef}
            accounts={accounts}
            filteredMachines={filteredPickerMachines}
            totalMachines={machines.length}
            selectedTargets={selectedTargets}
            targetSearch={targetSearch}
            onTargetSearchChange={setTargetSearch}
            targetAccountFilter={targetAccountFilter}
            onTargetAccountFilterChange={setTargetAccountFilter}
            targetStateFilter={targetStateFilter}
            onTargetStateFilterChange={setTargetStateFilter}
            onToggleTarget={toggleTarget}
            onSelectAllRunning={selectAllRunning}
            onSelectAllFiltered={selectAllFiltered}
            onClearSelection={() => setSelectedTargets(new Set())}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <CommandHistoryPanel
            historyTab={historyTab}
            onHistoryTabChange={setHistoryTab}
            historySearch={historySearch}
            onHistorySearchChange={setHistorySearch}
            runs={runs}
            savedCommands={savedCommands}
            selectedJobId={selectedJobId}
            isLoading={historyLoading}
            onRefresh={handleRefreshHistory}
            onSelectJob={selectJob}
            onReRun={handleReRun}
            onTogglePin={(jobId, pinned) => void handleTogglePin(jobId, pinned)}
            onDeleteJob={(jobId) => void handleDeleteJob(jobId)}
          />
        </div>

        <div className="lg:col-span-7">
          <CommandOutputViewer
            viewedJob={viewedJob}
            streamLoading={streamLoading}
            filteredTargets={filteredViewedTargets}
            targetStatusFilter={targetStatusFilter}
            onTargetStatusFilterChange={setTargetStatusFilter}
            expandedKeys={expandedKeys}
            onExpandedKeysChange={setExpandedKeys}
            onExpandAll={handleExpandAll}
            onCollapseAll={handleCollapseAll}
            cancellingJob={cancellingJob}
            cancellingTargetKey={cancellingTargetKey}
            copiedTargetKey={copiedTargetKey}
            onCancelJob={() => void handleCancelJob()}
            onCancelTarget={(target) => void handleCancelTarget(target)}
            onTogglePin={(jobId, pinned) => void handleTogglePin(jobId, pinned)}
            onCopyOutput={handleCopyOutput}
          />
        </div>
      </div>
    </div>
  );
}
