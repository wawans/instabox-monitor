import {
  AlertTriangle,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  History,
  Loader2,
  Pin,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  SlidersHorizontal,
  Square,
  Terminal,
  Trash2,
  XCircle,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { VMStateBadge } from '../components/StateBadge';
import { stripAnsi } from '../lib/ansi';
import { api, ApiError } from '../lib/api';
import { formatRelativeTime } from '../lib/format';
import type {
  CommandJob,
  CommandJobTarget,
  CommandStreamEvent,
  FleetMachine,
  FleetResponse,
  SavedCommandSummary,
} from '../types/instabox';

type HistoryTab = 'runs' | 'saved';
type TargetStatusFilter = 'all' | 'active' | 'failed' | 'succeeded' | 'skipped';

const QUICK_PRESETS = [
  { label: 'apt update', cmd: 'sudo apt update -y', env: 'DEBIAN_FRONTEND=noninteractive' },
  { label: 'apt upgrade', cmd: 'sudo apt update -y && sudo apt upgrade -y', env: 'DEBIAN_FRONTEND=noninteractive' },
  { label: 'df -h', cmd: 'df -h', env: '' },
  { label: 'free -m', cmd: 'free -m', env: '' },
  { label: 'uptime', cmd: 'uptime', env: '' },
];

function vmKey(accountId: string, machineId: string): string {
  return `${accountId}:${machineId}`;
}

function parseEnvsText(raw: string): { envs: Record<string, string>; error?: string } {
  const envs: Record<string, string> = {};
  const lines = raw.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) {
      return { envs, error: `Invalid env line "${trimmed}" (expected KEY=VALUE)` };
    }
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1);
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      return { envs, error: `Invalid environment variable name "${key}"` };
    }
    envs[key] = val;
  }
  return { envs };
}

function jobStatusBadgeClass(status: string): string {
  switch (status) {
    case 'running':
    case 'waking':
      return 'bg-sky-500/15 text-sky-600 dark:text-sky-400';
    case 'completed':
    case 'succeeded':
      return 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400';
    case 'partial_failed':
      return 'bg-amber-500/15 text-amber-600 dark:text-amber-400';
    case 'failed':
      return 'bg-rose-500/15 text-rose-600 dark:text-rose-400';
    case 'cancelled':
      return 'bg-slate-500/15 text-slate-600 dark:text-slate-400';
    case 'skipped':
    case 'queued':
    default:
      return 'bg-slate-500/15 text-slate-500 dark:text-slate-400';
  }
}

function targetStatusLabel(t: CommandJobTarget): string {
  if (t.status === 'succeeded') return `exit ${t.exitCode ?? 0}`;
  if (t.status === 'failed') {
    if (t.timedOut) return 'timed out';
    if (t.oomKilled) return 'OOM killed';
    if (t.exitCode !== undefined && t.exitCode !== null) return `exit ${t.exitCode}`;
    return 'failed';
  }
  return t.status;
}

export function CommandsPage({
  fleet,
  jobRefreshTick,
  onActiveJobsChanged,
}: {
  fleet: FleetResponse | null;
  jobRefreshTick: number;
  onActiveJobsChanged?: (count: number) => void;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const composerRef = useRef<HTMLDivElement | null>(null);
  const targetPickerRef = useRef<HTMLDivElement | null>(null);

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
  const [targetAccountFilter, setTargetAccountFilter] = useState('');
  const [targetStateFilter, setTargetStateFilter] = useState('');
  const [targetSearch, setTargetSearch] = useState('');

  // History state
  const [historyTab, setHistoryTab] = useState<HistoryTab>('runs');
  const [historySearch, setHistorySearch] = useState('');
  const [runs, setRuns] = useState<CommandJob[]>([]);
  const [savedCommands, setSavedCommands] = useState<SavedCommandSummary[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);

  // Active output viewer state
  const [selectedJobId, setSelectedJobId] = useState<string>(() => searchParams.get('job') ?? '');
  const [viewedJob, setViewedJob] = useState<CommandJob | null>(null);
  const [streamLoading, setStreamLoading] = useState(false);
  const [targetStatusFilter, setTargetStatusFilter] = useState<TargetStatusFilter>('all');
  const [expandedTargets, setExpandedTargets] = useState<Record<string, boolean>>({});
  const [copiedTargetKey, setCopiedTargetKey] = useState<string | null>(null);
  const [cancellingJob, setCancellingJob] = useState(false);
  const [cancellingTargetKey, setCancellingTargetKey] = useState<string | null>(null);

  const machines = fleet?.machines ?? [];
  const accounts = fleet?.accounts ?? [];

  const machineMap = useMemo(() => {
    const map = new Map<string, FleetMachine>();
    for (const m of machines) {
      map.set(vmKey(m.accountId, m.id), m);
    }
    return map;
  }, [machines]);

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

  // Sync URL ?job=... when selectedJobId changes
  const selectJob = useCallback(
    (jobId: string) => {
      setSelectedJobId(jobId);
      setExpandedTargets({});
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
      if (targetAccountFilter && m.accountId !== targetAccountFilter) return false;
      if (targetStateFilter && m.state !== targetStateFilter) return false;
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

  // Load history (runs + saved)
  const loadHistory = useCallback(async () => {
    try {
      const [runsRes, savedRes] = await Promise.all([
        api.listCommandJobs({ view: 'runs', q: historySearch.trim() || undefined, limit: 60 }),
        api.listCommandJobs({ view: 'saved', q: historySearch.trim() || undefined, limit: 60 }),
      ]);
      const nextRuns = runsRes.jobs ?? [];
      setRuns(nextRuns);
      setSavedCommands(savedRes.saved ?? []);
      onActiveJobsChanged?.(runsRes.activeJobIds?.length ?? 0);

      // Auto-select most recent active or latest run if nothing selected yet
      setSelectedJobId((prev) => {
        if (prev) return prev;
        if (runsRes.activeJobIds?.length > 0) return runsRes.activeJobIds[0];
        if (nextRuns.length > 0) return nextRuns[0].id;
        return '';
      });
    } catch {
      // ignore transient errors; retry on next trigger
    } finally {
      setHistoryLoading(false);
    }
  }, [historySearch, onActiveJobsChanged]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory, jobRefreshTick]);

  // Subscribe to SSE stream for selectedJobId
  useEffect(() => {
    if (!selectedJobId) {
      setViewedJob(null);
      return;
    }

    let closed = false;
    setStreamLoading(true);
    const es = new EventSource(`/api/commands/jobs/${encodeURIComponent(selectedJobId)}/stream`);

    const applyInitialExpand = (job: CommandJob) => {
      setExpandedTargets((prev) => {
        if (Object.keys(prev).length > 0) return prev;
        const next: Record<string, boolean> = {};
        const targets = job.targets ?? [];
        for (const t of targets) {
          const k = vmKey(t.accountId, t.machineId);
          // Auto-expand running, waking, failed, or single-target runs
          next[k] = targets.length === 1 || t.status === 'running' || t.status === 'waking' || t.status === 'failed';
        }
        return next;
      });
    };

    es.addEventListener('snapshot', (ev) => {
      if (closed) return;
      try {
        const parsed = JSON.parse((ev as MessageEvent).data) as CommandStreamEvent;
        if (parsed.job) {
          setViewedJob(parsed.job);
          applyInitialExpand(parsed.job);
          setStreamLoading(false);
          if (parsed.job.status !== 'running') {
            es.close();
          }
        }
      } catch {
        setStreamLoading(false);
      }
    });

    es.addEventListener('target_status', (ev) => {
      if (closed) return;
      try {
        const parsed = JSON.parse((ev as MessageEvent).data) as CommandStreamEvent;
        if (!parsed.target || !parsed.targetKey) return;
        const updated = parsed.target;
        const key = parsed.targetKey;
        setViewedJob((prev) => {
          if (!prev) return prev;
          const nextTargets = (prev.targets ?? []).map((t) => {
            if (vmKey(t.accountId, t.machineId) !== key) return t;
            return {
              ...updated,
              stdout: t.stdout ?? '',
              stderr: t.stderr ?? '',
            };
          });
          return { ...prev, targets: nextTargets };
        });
        if (updated.status === 'failed' || updated.status === 'running' || updated.status === 'waking') {
          setExpandedTargets((prev) => ({ ...prev, [key]: true }));
        }
      } catch {
        // ignore malformed event
      }
    });

    es.addEventListener('chunk', (ev) => {
      if (closed) return;
      try {
        const parsed = JSON.parse((ev as MessageEvent).data) as CommandStreamEvent;
        if (!parsed.targetKey || !parsed.data) return;
        const key = parsed.targetKey;
        const stream = parsed.stream === 'stderr' ? 'stderr' : 'stdout';
        const chunk = parsed.data;
        setViewedJob((prev) => {
          if (!prev) return prev;
          const nextTargets = (prev.targets ?? []).map((t) => {
            if (vmKey(t.accountId, t.machineId) !== key) return t;
            return {
              ...t,
              [stream]: (t[stream] ?? '') + chunk,
            };
          });
          return { ...prev, targets: nextTargets };
        });
      } catch {
        // ignore malformed event
      }
    });

    es.addEventListener('job_status', (ev) => {
      if (closed) return;
      try {
        const parsed = JSON.parse((ev as MessageEvent).data) as CommandStreamEvent;
        if (parsed.job) {
          const summary = parsed.job;
          setViewedJob((prev) => (prev ? { ...prev, ...summary, targets: prev.targets } : summary));
        }
      } catch {
        // ignore
      }
      es.close();
      void loadHistory();
    });

    es.onerror = () => {
      setStreamLoading(false);
    };

    return () => {
      closed = true;
      es.close();
    };
  }, [selectedJobId, loadHistory]);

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
      await loadHistory();
    } catch (err) {
      setComposerError(err instanceof ApiError ? err.message : 'Failed to start command execution');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReRun = (
    item: {
      cmd: string;
      cwd?: string;
      timeoutSeconds: number;
      wakeBeforeRun: boolean;
      envNames?: string[];
      targets?: CommandJobTarget[];
    },
    mode: 'same' | 'new',
  ) => {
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
      await loadHistory();
      if (viewedJob?.id === jobId) {
        setViewedJob((prev) => (prev ? { ...prev, pinned: !pinned } : prev));
      }
    } catch {
      // ignore
    }
  };

  const handleDeleteJob = async (jobId: string) => {
    try {
      await api.deleteCommandJob(jobId);
      if (selectedJobId === jobId) {
        selectJob('');
      }
      await loadHistory();
    } catch (err) {
      setComposerError(err instanceof ApiError ? err.message : 'Failed to delete history entry');
    }
  };

  const handleCancelJob = async () => {
    if (!viewedJob) return;
    setCancellingJob(true);
    try {
      await api.cancelCommandJob(viewedJob.id);
    } catch {
      // ignore if already finished
    } finally {
      setCancellingJob(false);
    }
  };

  const handleCancelTarget = async (t: CommandJobTarget) => {
    if (!viewedJob) return;
    const key = vmKey(t.accountId, t.machineId);
    setCancellingTargetKey(key);
    try {
      await api.cancelCommandTarget(viewedJob.id, t.accountId, t.machineId);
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

  const setAllExpanded = (expanded: boolean) => {
    const next: Record<string, boolean> = {};
    for (const t of viewedJob?.targets ?? []) {
      next[vmKey(t.accountId, t.machineId)] = expanded;
    }
    setExpandedTargets(next);
  };

  const copyOutput = (t: CommandJobTarget) => {
    const key = vmKey(t.accountId, t.machineId);
    const combined = [stripAnsi(t.stdout ?? ''), stripAnsi(t.stderr ?? '')].filter(Boolean).join('\n');
    void navigator.clipboard.writeText(combined || t.error || '');
    setCopiedTargetKey(key);
    setTimeout(() => setCopiedTargetKey((prev) => (prev === key ? null : prev)), 1500);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-bold">
            <Terminal className="h-5 w-5 text-sky-500" />
            Shell Commands
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Execute shell commands on one or multiple VMs simultaneously with live background streaming and reusable history.
          </p>
        </div>
      </div>

      {/* Composer + Target Picker */}
      <div
        ref={composerRef}
        className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70 lg:grid-cols-12"
      >
        {/* Left: Command Input & Options */}
        <div className="space-y-3 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Shell Command (<code className="font-mono text-[11px]">bash -lc</code> as <code className="font-mono text-[11px]">dev</code>)
            </label>
            <div className="flex flex-wrap items-center gap-1">
              {QUICK_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setCmd(p.cmd);
                    if (p.env && !envsText.includes(p.env)) {
                      setShowAdvanced(true);
                      setEnvsText((prev) => (prev.trim() ? `${prev.trim()}\n${p.env}` : p.env));
                    }
                  }}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-600 hover:border-sky-500 hover:text-sky-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:text-sky-400"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <textarea
            rows={4}
            value={cmd}
            onChange={(e) => setCmd(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                void handleRunCommand();
              }
            }}
            placeholder="sudo apt update -y"
            className="w-full rounded-lg border border-slate-200 bg-slate-950 p-3 font-mono text-xs text-slate-100 outline-none focus:border-sky-500 dark:border-slate-700"
          />

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Working Directory (optional)
              </label>
              <input
                type="text"
                value={cwd}
                onChange={(e) => setCwd(e.target.value)}
                placeholder="/data/home"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Timeout (seconds, max 600)
              </label>
              <input
                type="number"
                min={1}
                max={600}
                value={timeoutSeconds}
                onChange={(e) => setTimeoutSeconds(Math.max(1, Math.min(600, Number(e.target.value) || 120)))}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={wakeBeforeRun}
                onChange={(e) => setWakeBeforeRun(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
              />
              <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-200">
                <Zap className="h-3.5 w-3.5 text-emerald-500" />
                Wake &amp; Run stopped/suspended VMs
              </span>
            </label>

            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-sky-500 dark:text-slate-400"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Advanced (envs &amp; stdin)
              {showAdvanced ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            </button>
          </div>

          {showAdvanced && (
            <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="text-[11px] text-amber-600 dark:text-amber-400">
                Zero-Leak: Environment variable values and stdin are never persisted to SQLite history.
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Environment Variables (KEY=VALUE per line)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setEnvsText((prev) =>
                        prev.includes('DEBIAN_FRONTEND=noninteractive')
                          ? prev
                          : prev.trim()
                            ? `${prev.trim()}\nDEBIAN_FRONTEND=noninteractive`
                            : 'DEBIAN_FRONTEND=noninteractive',
                      )
                    }
                    className="font-mono text-[10px] text-sky-600 hover:underline dark:text-sky-400"
                  >
                    + DEBIAN_FRONTEND=noninteractive
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={envsText}
                  onChange={(e) => setEnvsText(e.target.value)}
                  placeholder="DEBIAN_FRONTEND=noninteractive"
                  className="w-full rounded-lg border border-slate-200 bg-white p-2 font-mono text-xs outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Stdin (UTF-8, optional)
                </label>
                <textarea
                  rows={2}
                  value={stdinText}
                  onChange={(e) => setStdinText(e.target.value)}
                  placeholder="Optional text piped to command stdin..."
                  className="w-full rounded-lg border border-slate-200 bg-white p-2 font-mono text-xs outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
            </div>
          )}

          {reRunNotice && (
            <div className="flex items-start justify-between gap-2 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-700 dark:text-sky-300">
              <span>{reRunNotice}</span>
              <button type="button" onClick={() => setReRunNotice(null)} className="font-semibold underline">
                Dismiss
              </button>
            </div>
          )}

          {composerError && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-400">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{composerError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {selectedSummary.total === 0 ? (
                <span>No VMs selected</span>
              ) : (
                <span>
                  <strong className="text-slate-800 dark:text-slate-200">{selectedSummary.total}</strong> selected (
                  {selectedSummary.running} running
                  {selectedSummary.wakeable > 0 &&
                    `, ${selectedSummary.wakeable} ${wakeBeforeRun ? 'will wake' : 'stopped/suspended -> skip'}`}
                  {selectedSummary.unavailable > 0 && `, ${selectedSummary.unavailable} unavailable`})
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={submitting || !cmd.trim() || selectedTargets.size === 0}
              onClick={() => void handleRunCommand()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-45"
              title="Run command (Ctrl+Enter / Cmd+Enter)"
            >
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
              Run on {selectedTargets.size} VM{selectedTargets.size === 1 ? '' : 's'}
            </button>
          </div>
        </div>

        {/* Right: Target VM Selector */}
        <div
          ref={targetPickerRef}
          className="flex flex-col rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60 lg:col-span-6"
        >
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Target VMs ({selectedTargets.size} / {machines.length})
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={selectAllRunning}
                className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
              >
                Select Running
              </button>
              <button
                type="button"
                onClick={selectAllFiltered}
                className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={() => setSelectedTargets(new Set())}
                className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="mb-2 grid grid-cols-1 gap-1.5 sm:grid-cols-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={targetSearch}
                onChange={(e) => setTargetSearch(e.target.value)}
                placeholder="Filter VMs..."
                className="w-full rounded-lg border border-slate-200 bg-white py-1 pl-7 pr-2 text-xs outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            <select
              value={targetAccountFilter}
              onChange={(e) => setTargetAccountFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="">All Accounts</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>

            <select
              value={targetStateFilter}
              onChange={(e) => setTargetStateFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="">All States</option>
              <option value="running">Running</option>
              <option value="suspended">Suspended</option>
              <option value="stopped">Stopped</option>
            </select>
          </div>

          <div className="max-h-60 flex-1 space-y-1 overflow-y-auto pr-1">
            {filteredPickerMachines.length === 0 ? (
              <div className="flex h-28 flex-col items-center justify-center text-xs text-slate-400">
                <Server className="mb-1 h-5 w-5" />
                No VMs match filters.
              </div>
            ) : (
              filteredPickerMachines.map((m) => {
                const key = vmKey(m.accountId, m.id);
                const checked = selectedTargets.has(key);
                const disabled = !m.canWrite;
                return (
                  <label
                    key={key}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                      disabled
                        ? 'cursor-not-allowed border-slate-200/70 bg-slate-100/60 opacity-55 dark:border-slate-800/70 dark:bg-slate-900/40'
                        : checked
                          ? 'cursor-pointer border-sky-500/60 bg-sky-500/10'
                          : 'cursor-pointer border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <input
                        type="checkbox"
                        disabled={disabled}
                        checked={checked}
                        onChange={() => toggleTarget(key)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                      />
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-slate-800 dark:text-slate-100">{m.name}</div>
                        <div className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                          {m.accountName} · {m.id}
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {!m.canWrite && (
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                          {m.readOnly ? 'RO' : 'Disabled'}
                        </span>
                      )}
                      <VMStateBadge state={m.state} />
                    </div>
                  </label>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Bottom Split: History Panel (Left) + Live / Stored Output Viewer (Right) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Command History Panel */}
        <div className="flex flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70 lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-3 dark:border-slate-800">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs dark:border-slate-800 dark:bg-slate-950">
              <button
                type="button"
                onClick={() => setHistoryTab('runs')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors ${
                  historyTab === 'runs'
                    ? 'bg-white text-sky-600 shadow-xs dark:bg-slate-800 dark:text-sky-400'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                <History className="h-3.5 w-3.5" />
                Runs ({runs.length})
              </button>
              <button
                type="button"
                onClick={() => setHistoryTab('saved')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors ${
                  historyTab === 'saved'
                    ? 'bg-white text-sky-600 shadow-xs dark:bg-slate-800 dark:text-sky-400'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" />
                Saved / Pinned ({savedCommands.length})
              </button>
            </div>

            <button
              type="button"
              onClick={() => void loadHistory()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              title="Refresh history"
            >
              <RefreshCw className={`h-3 w-3 ${historyLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="border-b border-slate-200 px-3 py-2 dark:border-slate-800">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Search command, cwd, or VM..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1 pl-7 pr-2 text-xs outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="max-h-[580px] divide-y divide-slate-200 overflow-y-auto dark:divide-slate-800">
            {historyTab === 'runs' ? (
              runs.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  No command runs yet. Run a command above to see live output and history.
                </div>
              ) : (
                runs.map((job) => {
                  const active = selectedJobId === job.id;
                  const targetCount = job.targets?.length ?? job.totalTargets;
                  return (
                    <div
                      key={job.id}
                      onClick={() => selectJob(job.id)}
                      className={`cursor-pointer p-3 transition-colors ${
                        active ? 'bg-sky-500/10' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <code className="line-clamp-2 break-all font-mono text-xs font-semibold text-slate-800 dark:text-slate-100">
                          {job.cmd}
                        </code>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${jobStatusBadgeClass(
                            job.status,
                          )}`}
                        >
                          {job.status === 'running' && <Loader2 className="h-2.5 w-2.5 animate-spin" />}
                          {job.status}
                        </span>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-mono">
                          {job.succeededCount}/{job.totalTargets} ok
                          {job.failedCount > 0 ? ` · ${job.failedCount} fail` : ''}
                          {job.skippedCount > 0 ? ` · ${job.skippedCount} skip` : ''}
                        </span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {formatRelativeTime(job.createdAt)}
                        </span>
                        {job.cwd && (
                          <>
                            <span>·</span>
                            <span className="truncate font-mono">{job.cwd}</span>
                          </>
                        )}
                      </div>

                      <div
                        className="mt-2 flex flex-wrap items-center justify-between gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex flex-wrap items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleReRun(job, 'same')}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-700 hover:border-sky-500 hover:text-sky-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                            title="Load command & select the same target VMs"
                          >
                            <RotateCcw className="h-2.5 w-2.5" />
                            Same VMs ({targetCount})
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReRun(job, 'new')}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-700 hover:border-sky-500 hover:text-sky-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                            title="Load command and choose new target VMs"
                          >
                            <Server className="h-2.5 w-2.5" />
                            New VMs
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleTogglePin(job.id, job.pinned)}
                            className={`rounded p-1 hover:bg-slate-200/70 dark:hover:bg-slate-800 ${
                              job.pinned ? 'text-amber-500' : 'text-slate-400'
                            }`}
                            title={job.pinned ? 'Unpin command' : 'Pin command'}
                          >
                            <Pin className="h-3.5 w-3.5" />
                          </button>
                          {job.status !== 'running' && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteJob(job.id)}
                              className="rounded p-1 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                              title="Delete run from history"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )
            ) : savedCommands.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No saved or deduplicated commands yet.
              </div>
            ) : (
              savedCommands.map((item) => (
                <div
                  key={`${item.cmd}::${item.cwd ?? ''}`}
                  onClick={() => selectJob(item.latestJobId)}
                  className={`cursor-pointer p-3 transition-colors ${
                    selectedJobId === item.latestJobId ? 'bg-sky-500/10' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <code className="line-clamp-2 break-all font-mono text-xs font-semibold text-slate-800 dark:text-slate-100">
                      {item.cmd}
                    </code>
                    <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {item.runCount}x
                    </span>
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className={`rounded-full px-1.5 py-0.2 text-[10px] font-semibold ${jobStatusBadgeClass(item.latestStatus)}`}>
                      last: {item.latestStatus}
                    </span>
                    <span>{formatRelativeTime(item.lastRunAt)}</span>
                    {item.cwd && <span className="font-mono">{item.cwd}</span>}
                  </div>

                  <div
                    className="mt-2 flex flex-wrap items-center justify-between gap-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleReRun(item, 'same')}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-700 hover:border-sky-500 hover:text-sky-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <RotateCcw className="h-2.5 w-2.5" />
                        Same VMs ({item.targets.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReRun(item, 'new')}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-700 hover:border-sky-500 hover:text-sky-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <Server className="h-2.5 w-2.5" />
                        New VMs
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleTogglePin(item.latestJobId, item.pinned)}
                      className={`rounded p-1 hover:bg-slate-200/70 dark:hover:bg-slate-800 ${
                        item.pinned ? 'text-amber-500' : 'text-slate-400'
                      }`}
                      title={item.pinned ? 'Unpin command' : 'Pin command'}
                    >
                      <Pin className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Live & Historical Output Viewer */}
        <div className="flex flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70 lg:col-span-7">
          {!viewedJob ? (
            <div className="flex min-h-[340px] flex-col items-center justify-center p-8 text-center text-xs text-slate-400">
              {streamLoading ? (
                <>
                  <Loader2 className="mb-2 h-5 w-5 animate-spin text-sky-500" />
                  Connecting to command output stream...
                </>
              ) : (
                <>
                  <Terminal className="mb-2 h-8 w-8 text-slate-400/70" />
                  Select a command run from history or execute a new command to inspect live output.
                </>
              )}
            </div>
          ) : (
            <>
              <div className="space-y-2.5 border-b border-slate-200 p-4 dark:border-slate-800">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${jobStatusBadgeClass(
                          viewedJob.status,
                        )}`}
                      >
                        {viewedJob.status === 'running' && <Loader2 className="h-3 w-3 animate-spin" />}
                        {viewedJob.status}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {viewedJob.succeededCount}/{viewedJob.totalTargets} succeeded
                        {viewedJob.failedCount > 0 ? ` · ${viewedJob.failedCount} failed` : ''}
                        {viewedJob.skippedCount > 0 ? ` · ${viewedJob.skippedCount} skipped` : ''}
                      </span>
                      <span className="text-[11px] text-slate-400">{formatRelativeTime(viewedJob.startedAt)}</span>
                    </div>
                    <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-950 px-3 py-2 font-mono text-xs text-sky-300">
                      {viewedJob.cmd}
                    </pre>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {viewedJob.status === 'running' && (
                      <button
                        type="button"
                        disabled={cancellingJob}
                        onClick={() => void handleCancelJob()}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                      >
                        {cancellingJob ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Square className="h-3 w-3" />}
                        Cancel All
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleTogglePin(viewedJob.id, viewedJob.pinned)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                        viewedJob.pinned
                          ? 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Pin className="h-3.5 w-3.5" />
                      {viewedJob.pinned ? 'Pinned' : 'Pin'}
                    </button>
                  </div>
                </div>

                {viewedJob.status === 'running' && (
                  <div className="flex items-center gap-2 rounded-lg border border-sky-500/25 bg-sky-500/10 px-3 py-1.5 text-[11px] text-sky-700 dark:text-sky-300">
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                    Running in background on server — closing or refreshing this page will not interrupt execution.
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-1 text-[11px]">
                    {(
                      [
                        ['all', 'All'],
                        ['active', 'Running'],
                        ['failed', 'Failed'],
                        ['succeeded', 'Succeeded'],
                        ['skipped', 'Skipped'],
                      ] as const
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setTargetStatusFilter(val)}
                        className={`rounded-md px-2 py-0.5 font-medium ${
                          targetStatusFilter === val
                            ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                            : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setAllExpanded(true)}
                      className="rounded border border-slate-200 px-2 py-0.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      Expand All
                    </button>
                    <button
                      type="button"
                      onClick={() => setAllExpanded(false)}
                      className="rounded border border-slate-200 px-2 py-0.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      Collapse All
                    </button>
                  </div>
                </div>
              </div>

              {/* Per-VM Accordion Output List */}
              <div className="max-h-[600px] space-y-2.5 overflow-y-auto p-4">
                {filteredViewedTargets.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400">
                    No target VMs match the selected status filter.
                  </div>
                ) : (
                  filteredViewedTargets.map((t) => {
                    const key = vmKey(t.accountId, t.machineId);
                    const expanded = Boolean(expandedTargets[key]);
                    const isActive = t.status === 'queued' || t.status === 'waking' || t.status === 'running';
                    const cleanStdout = stripAnsi(t.stdout ?? '');
                    const cleanStderr = stripAnsi(t.stderr ?? '');

                    return (
                      <div
                        key={key}
                        className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800"
                      >
                        <div
                          onClick={() =>
                            setExpandedTargets((prev) => ({
                              ...prev,
                              [key]: !expanded,
                            }))
                          }
                          className="flex cursor-pointer flex-wrap items-center justify-between gap-2 bg-slate-50 px-3 py-2 text-xs hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800/70"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            {expanded ? (
                              <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                            ) : (
                              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                            )}
                            <span className="truncate font-semibold">{t.machineName}</span>
                            <span className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                              {t.accountName}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${jobStatusBadgeClass(
                                t.status,
                              )}`}
                            >
                              {isActive && <Loader2 className="h-2.5 w-2.5 animate-spin" />}
                              {t.status === 'succeeded' && <CheckCircle2 className="h-2.5 w-2.5" />}
                              {t.status === 'failed' && <XCircle className="h-2.5 w-2.5" />}
                              {targetStatusLabel(t)}
                            </span>
                          </div>

                          <div
                            className="flex items-center gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {isActive && (
                              <button
                                type="button"
                                disabled={cancellingTargetKey === key}
                                onClick={() => void handleCancelTarget(t)}
                                className="inline-flex items-center gap-1 rounded border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] font-semibold text-rose-600 hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-400"
                                title="Stop command on this VM only"
                              >
                                <Square className="h-2.5 w-2.5" />
                                Stop
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => copyOutput(t)}
                              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:hover:bg-slate-800"
                            >
                              {copiedTargetKey === key ? (
                                <Check className="h-3 w-3 text-emerald-500" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                              Copy
                            </button>
                          </div>
                        </div>

                        {expanded && (
                          <div className="space-y-2 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-200">
                            {t.error && (
                              <div className="rounded border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-rose-300">
                                {t.error}
                              </div>
                            )}
                            {cleanStdout && (
                              <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words text-slate-100">
                                {cleanStdout}
                              </pre>
                            )}
                            {cleanStderr && (
                              <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words border-t border-slate-800 pt-2 text-rose-300">
                                {cleanStderr}
                              </pre>
                            )}
                            {!cleanStdout && !cleanStderr && !t.error && (
                              <div className="text-slate-500">
                                {isActive ? 'Waiting for command output...' : '(no output)'}
                              </div>
                            )}
                            {t.truncated && (
                              <div className="text-[10px] text-amber-400">
                                Output exceeded buffer limit and was truncated.
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
