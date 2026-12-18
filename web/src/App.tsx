import { useQuery, useQueryClient } from '@tanstack/react-query';
import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/app/AppShell';
import { Loader } from '@/components/ui/loader';
import { LoginPage } from '@/features/auth/LoginPage';
import { FleetPage } from '@/features/fleet/FleetPage';
import { useAppToast } from '@/hooks/useAppToast';
import { useSSE } from '@/hooks/useSSE';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/queryKeys';
import type { AuthStatus } from '@/types/instabox';

const VMDetailPage = lazy(() =>
  import('@/features/vm-detail/VMDetailPage').then((m) => ({ default: m.VMDetailPage })),
);
const PortsPage = lazy(() =>
  import('@/features/ports/PortsPage').then((m) => ({ default: m.PortsPage })),
);
const CommandsPage = lazy(() =>
  import('@/features/commands/CommandsPage').then((m) => ({ default: m.CommandsPage })),
);
const AccountsPage = lazy(() =>
  import('@/features/accounts/AccountsPage').then((m) => ({ default: m.AccountsPage })),
);

export default function App() {
  const queryClient = useQueryClient();
  const toast = useAppToast();

  const { data: auth, isLoading: authLoading } = useQuery<AuthStatus>({
    queryKey: queryKeys.authStatus,
    queryFn: async () => {
      try {
        return await api.getAuthStatus();
      } catch {
        return { authEnabled: false, authenticated: true };
      }
    },
    staleTime: 60_000,
    retry: false,
  });

  const isAuthed = Boolean(auth && (!auth.authEnabled || auth.authenticated));

  const sseState = useSSE(isAuthed);

  const { data: fleet } = useQuery({
    queryKey: queryKeys.fleet,
    queryFn: api.getFleet,
    enabled: isAuthed,
  });

  const { data: commandSummary } = useQuery({
    queryKey: queryKeys.commandActiveCount,
    queryFn: () => api.listCommandJobs({ limit: 1 }),
    enabled: isAuthed,
  });

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // proceed with local auth state clear even if session already expired
    }
    queryClient.clear();
    queryClient.setQueryData<AuthStatus>(queryKeys.authStatus, {
      authEnabled: true,
      authenticated: false,
    });
    toast.info('Signed out');
  };

  if (authLoading || !auth) {
    return (
      <div className="flex min-h-svh items-center justify-center gap-2.5 bg-background text-sm text-muted-foreground">
        <Loader size="sm" />
        <span>Loading InstaBox Monitor…</span>
      </div>
    );
  }

  if (auth.authEnabled && !auth.authenticated) {
    return (
      <LoginPage
        onSuccess={(username) => {
          queryClient.setQueryData<AuthStatus>(queryKeys.authStatus, {
            authEnabled: true,
            authenticated: true,
            username,
          });
        }}
      />
    );
  }

  const machines = fleet?.machines ?? [];
  const totalPorts = machines.reduce((sum, m) => sum + (m.portsCount ?? 0), 0);
  const degradedAccountCount =
    (fleet?.summary.degradedAccounts ?? 0) +
    (fleet?.summary.autoDisabledAccounts ?? 0) +
    (fleet?.summary.keyErrorAccounts ?? 0);

  return (
    <AppShell
      sseState={sseState}
      authEnabled={auth.authEnabled}
      username={auth.username}
      onLogout={() => void handleLogout()}
      vmCount={fleet?.summary.totalVMs ?? 0}
      accountCount={fleet?.summary.totalAccounts ?? 0}
      degradedAccountCount={degradedAccountCount}
      portCount={totalPorts}
      activeCommandCount={commandSummary?.activeJobIds?.length ?? 0}
      machines={machines}
    >
      <Suspense
        fallback={
          <div className="flex flex-1 items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
            <Loader size="sm" />
            <span>Loading view…</span>
          </div>
        }
      >
        <Routes>
          <Route path="/" element={<FleetPage />} />
          <Route path="/accounts/:accountId/vms/:machineId" element={<VMDetailPage />} />
          <Route path="/ports" element={<PortsPage />} />
          <Route path="/commands" element={<CommandsPage />} />
          <Route path="/accounts" element={<AccountsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </AppShell>
  );
}
