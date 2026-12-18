import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useActiveOps } from '@/hooks/useActiveOps';
import { queryKeys } from '@/lib/queryKeys';
import type { Operation, SSEEvent } from '@/types/instabox';

export type SSEState = 'connecting' | 'connected' | 'reconnecting';

export function useSSE(enabled: boolean): SSEState {
  const [state, setState] = useState<SSEState>('connecting');
  const queryClient = useQueryClient();
  const { recordOperation } = useActiveOps();

  useEffect(() => {
    if (!enabled || typeof EventSource === 'undefined') return;

    let closed = false;
    let es: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const handleEvent = (ev: SSEEvent) => {
      if (ev.type === 'fleet_updated' || ev.type === 'account_updated') {
        void queryClient.invalidateQueries({ queryKey: queryKeys.fleet });
        void queryClient.invalidateQueries({ queryKey: queryKeys.ports });
        void queryClient.invalidateQueries({ queryKey: queryKeys.accounts });
        void queryClient.invalidateQueries({ queryKey: queryKeys.activity });
      } else if (ev.type === 'command_job_updated') {
        void queryClient.invalidateQueries({ queryKey: queryKeys.commands });
      } else if (ev.type === 'operation_updated' && ev.accountId && ev.machineId && ev.payload) {
        const op = ev.payload as Operation;
        recordOperation(ev.accountId, ev.machineId, op);
        if (op.state === 'succeeded' || op.state === 'failed') {
          void queryClient.invalidateQueries({ queryKey: queryKeys.fleet });
          void queryClient.invalidateQueries({ queryKey: queryKeys.ports });
          void queryClient.invalidateQueries({
            queryKey: queryKeys.vm(ev.accountId, ev.machineId),
          });
        }
      }
    };

    const connect = () => {
      if (closed) return;
      es = new EventSource('/api/events');
      es.onopen = () => {
        if (!closed) setState('connected');
      };
      es.onmessage = (msg) => {
        try {
          const parsed = JSON.parse(msg.data) as SSEEvent;
          if (parsed.type === 'connected') {
            setState('connected');
            return;
          }
          handleEvent(parsed);
        } catch {
          // ignore keepalive comments / non-JSON pings
        }
      };
      es.onerror = () => {
        if (closed) return;
        setState('reconnecting');
        es?.close();
        retryTimer = setTimeout(connect, 3000);
      };
    };

    connect();
    return () => {
      closed = true;
      if (retryTimer) clearTimeout(retryTimer);
      es?.close();
    };
  }, [enabled, queryClient, recordOperation]);

  return state;
}
