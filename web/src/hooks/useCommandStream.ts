import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { queryKeys } from '@/lib/queryKeys';
import { vmKey } from '@/lib/validators';
import type { CommandJob, CommandStreamEvent } from '@/types/instabox';

export function reduceCommandStreamEvent(
  prev: CommandJob | null,
  parsed: CommandStreamEvent,
): { job: CommandJob | null; autoExpandKey?: string; terminal?: boolean } {
  if (parsed.event === 'snapshot' && parsed.job) {
    return {
      job: parsed.job,
      terminal: parsed.job.status !== 'running',
    };
  }

  if (parsed.event === 'target_status' && parsed.target && parsed.targetKey) {
    const updated = parsed.target;
    const key = parsed.targetKey;
    const nextJob = prev
      ? {
          ...prev,
          targets: (prev.targets ?? []).map((t) =>
            vmKey(t.accountId, t.machineId) !== key
              ? t
              : {
                  ...updated,
                  stdout: t.stdout ?? '',
                  stderr: t.stderr ?? '',
                },
          ),
        }
      : prev;
    const shouldExpand =
      updated.status === 'failed' || updated.status === 'running' || updated.status === 'waking';
    return {
      job: nextJob,
      autoExpandKey: shouldExpand ? key : undefined,
    };
  }

  if (parsed.event === 'chunk' && parsed.targetKey && parsed.data) {
    const key = parsed.targetKey;
    const stream = parsed.stream === 'stderr' ? 'stderr' : 'stdout';
    const chunk = parsed.data;
    const nextJob = prev
      ? {
          ...prev,
          targets: (prev.targets ?? []).map((t) =>
            vmKey(t.accountId, t.machineId) !== key
              ? t
              : {
                  ...t,
                  [stream]: (t[stream] ?? '') + chunk,
                },
          ),
        }
      : prev;
    return { job: nextJob };
  }

  if (parsed.event === 'job_status' && parsed.job) {
    const summary = parsed.job;
    return {
      job: prev ? { ...prev, ...summary, targets: prev.targets } : summary,
      terminal: true,
    };
  }

  return { job: prev };
}

export function computeInitialExpandedKeys(job: CommandJob): string[] {
  const targets = job.targets ?? [];
  const expanded: string[] = [];
  for (const t of targets) {
    if (targets.length === 1 || t.status === 'running' || t.status === 'waking' || t.status === 'failed') {
      expanded.push(vmKey(t.accountId, t.machineId));
    }
  }
  return expanded;
}

export function useCommandStream(jobId: string) {
  const queryClient = useQueryClient();
  const [viewedJob, setViewedJob] = useState<CommandJob | null>(null);
  const [streamLoading, setStreamLoading] = useState(false);
  const [expandedKeys, setExpandedKeys] = useState<string[]>([]);

  useEffect(() => {
    setExpandedKeys([]);
    if (!jobId) {
      setViewedJob(null);
      setStreamLoading(false);
      return;
    }
    if (typeof EventSource === 'undefined') {
      setStreamLoading(false);
      return;
    }

    let closed = false;
    setStreamLoading(true);
    const es = new EventSource(`/api/commands/jobs/${encodeURIComponent(jobId)}/stream`);

    const addExpandedKey = (key: string) => {
      setExpandedKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
    };

    es.addEventListener('snapshot', (ev) => {
      if (closed) return;
      try {
        const parsed = JSON.parse((ev as MessageEvent).data) as CommandStreamEvent;
        if (parsed.job) {
          setViewedJob(parsed.job);
          setExpandedKeys((prev) => (prev.length > 0 ? prev : computeInitialExpandedKeys(parsed.job!)));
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
        const normalized: CommandStreamEvent = { ...parsed, event: 'target_status' };
        let expandKey: string | undefined;
        setViewedJob((prev) => {
          const res = reduceCommandStreamEvent(prev, normalized);
          expandKey = res.autoExpandKey;
          return res.job;
        });
        if (expandKey) addExpandedKey(expandKey);
      } catch {
        // ignore malformed SSE payload
      }
    });

    es.addEventListener('chunk', (ev) => {
      if (closed) return;
      try {
        const parsed = JSON.parse((ev as MessageEvent).data) as CommandStreamEvent;
        const normalized: CommandStreamEvent = { ...parsed, event: 'chunk' };
        setViewedJob((prev) => reduceCommandStreamEvent(prev, normalized).job);
      } catch {
        // ignore malformed SSE payload
      }
    });

    es.addEventListener('job_status', (ev) => {
      if (closed) return;
      try {
        const parsed = JSON.parse((ev as MessageEvent).data) as CommandStreamEvent;
        const normalized: CommandStreamEvent = { ...parsed, event: 'job_status' };
        setViewedJob((prev) => reduceCommandStreamEvent(prev, normalized).job);
      } catch {
        // ignore malformed SSE payload
      }
      es.close();
      void queryClient.invalidateQueries({ queryKey: queryKeys.commands });
    });

    es.onerror = () => {
      setStreamLoading(false);
    };

    return () => {
      closed = true;
      es.close();
    };
  }, [jobId, queryClient]);

  const setPinnedLocal = useCallback((pinned: boolean) => {
    setViewedJob((prev) => (prev ? { ...prev, pinned } : prev));
  }, []);

  return {
    viewedJob,
    streamLoading,
    expandedKeys,
    setExpandedKeys,
    setPinnedLocal,
  };
}
