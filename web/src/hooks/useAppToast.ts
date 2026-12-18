import { useMemo } from 'react';
import { useToastManager } from '@/components/ui/toast';

export function useAppToast() {
  const manager = useToastManager();

  return useMemo(
    () => ({
      success: (title: string, description?: string) =>
        manager.add({ title, description, type: 'success' }),
      error: (title: string, description?: string) =>
        manager.add({ title, description, type: 'destructive' }),
      warning: (title: string, description?: string) =>
        manager.add({ title, description, type: 'warning' }),
      info: (title: string, description?: string) =>
        manager.add({ title, description, type: 'info' }),
    }),
    [manager],
  );
}
