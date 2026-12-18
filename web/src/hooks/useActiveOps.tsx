import * as React from 'react';
import { vmKey } from '@/lib/validators';
import type { Operation } from '@/types/instabox';

interface ActiveOpsContextValue {
  activeOps: Record<string, Operation>;
  recordOperation: (accountId: string, machineId: string, op: Operation) => void;
  getOperation: (accountId: string, machineId: string) => Operation | undefined;
}

const ActiveOpsContext = React.createContext<ActiveOpsContextValue | null>(null);

export function ActiveOpsProvider({ children }: { children: React.ReactNode }) {
  const [activeOps, setActiveOps] = React.useState<Record<string, Operation>>({});
  const timersRef = React.useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  React.useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const recordOperation = React.useCallback((accountId: string, machineId: string, op: Operation) => {
    const key = vmKey(accountId, machineId);
    setActiveOps((prev) => ({ ...prev, [key]: op }));

    const existing = timersRef.current.get(key);
    if (existing) {
      clearTimeout(existing);
      timersRef.current.delete(key);
    }

    if (op.state === 'succeeded' || op.state === 'failed') {
      const timer = setTimeout(() => {
        setActiveOps((prev) => {
          if (prev[key]?.id !== op.id) return prev;
          const next = { ...prev };
          delete next[key];
          return next;
        });
        timersRef.current.delete(key);
      }, 8000);
      timersRef.current.set(key, timer);
    }
  }, []);

  const getOperation = React.useCallback(
    (accountId: string, machineId: string) => activeOps[vmKey(accountId, machineId)],
    [activeOps],
  );

  const value = React.useMemo(
    () => ({ activeOps, recordOperation, getOperation }),
    [activeOps, recordOperation, getOperation],
  );

  return <ActiveOpsContext.Provider value={value}>{children}</ActiveOpsContext.Provider>;
}

export function useActiveOps(): ActiveOpsContextValue {
  const ctx = React.useContext(ActiveOpsContext);
  if (!ctx) {
    throw new Error('useActiveOps must be used within an ActiveOpsProvider');
  }
  return ctx;
}
