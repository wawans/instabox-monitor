import { KeyIcon, PlusIcon, PulseIcon } from '@phosphor-icons/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as React from 'react';
import { useSearchParams } from 'react-router-dom';
import { Alert } from '@/components/ui/alert';
import { Badge, type BadgeProps } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Empty } from '@/components/ui/empty';
import { LayerCard } from '@/components/ui/layer-card';
import {
  PageHeader,
  PageHeaderActions,
  PageHeaderDescription,
  PageHeaderHeading,
  PageHeaderRow,
  PageHeaderTitle,
} from '@/components/ui/page-header';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { AccountCard } from '@/features/accounts/AccountCard';
import { AccountDialog, type AccountSavedInfo } from '@/features/accounts/AccountDialog';
import { RemoveAccountDialog } from '@/features/accounts/RemoveAccountDialog';
import { useAppToast } from '@/hooks/useAppToast';
import { api, ApiError } from '@/lib/api';
import { formatRelativeTime } from '@/lib/format';
import { queryKeys } from '@/lib/queryKeys';
import type { Account } from '@/types/instabox';

function activityBadgeVariant(eventType: string): BadgeProps['variant'] {
  const normalized = eventType.toLowerCase();
  if (
    normalized.includes('error') ||
    normalized.includes('fail') ||
    normalized.includes('auto_disabled') ||
    normalized.includes('delete') ||
    normalized.includes('remove')
  ) {
    return 'danger';
  }
  if (
    normalized.includes('warn') ||
    normalized.includes('rate') ||
    normalized.includes('disable') ||
    normalized.includes('unpublish')
  ) {
    return 'warning';
  }
  if (
    normalized.includes('publish') ||
    normalized.includes('wake') ||
    normalized.includes('sync') ||
    normalized.includes('create') ||
    normalized.includes('enable')
  ) {
    return 'info';
  }
  return 'neutral';
}

export function AccountsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const toast = useAppToast();

  const [dialogOpen, setDialogOpen] = React.useState(() => searchParams.get('add') === '1');
  const [editing, setEditing] = React.useState<Account | null>(null);
  const [removing, setRemoving] = React.useState<Account | null>(null);
  const [removeError, setRemoveError] = React.useState<string | null>(null);
  const [syncingIds, setSyncingIds] = React.useState<Record<string, boolean>>({});
  const [togglingIds, setTogglingIds] = React.useState<Record<string, boolean>>({});

  React.useEffect(() => {
    if (searchParams.get('add') === '1') {
      setEditing(null);
      setDialogOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('add');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const accountsQuery = useQuery({
    queryKey: queryKeys.accounts,
    queryFn: api.listAccounts,
  });

  const activityQuery = useQuery({
    queryKey: queryKeys.activity,
    queryFn: api.getActivity,
  });

  const invalidateFleetAndAccounts = React.useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.accounts }),
      queryClient.invalidateQueries({ queryKey: queryKeys.activity }),
      queryClient.invalidateQueries({ queryKey: queryKeys.fleet }),
    ]);
  }, [queryClient]);

  const syncMutation = useMutation({
    mutationFn: (account: Account) => api.syncAccount(account.id),
    onMutate: (account) => {
      setSyncingIds((prev) => ({ ...prev, [account.id]: true }));
    },
    onSuccess: async (_data, account) => {
      await invalidateFleetAndAccounts();
      toast.success('Account synced', account.name);
    },
    onError: (err, account) => {
      toast.error(
        `Sync failed for ${account.name}`,
        err instanceof ApiError ? err.message : 'Unable to sync account',
      );
    },
    onSettled: (_data, _err, account) => {
      setSyncingIds((prev) => {
        const next = { ...prev };
        delete next[account.id];
        return next;
      });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (account: Account) =>
      api.updateAccount(account.id, { enabled: !account.enabled }),
    onMutate: (account) => {
      setTogglingIds((prev) => ({ ...prev, [account.id]: true }));
    },
    onSuccess: async (_data, account) => {
      await invalidateFleetAndAccounts();
      toast.success(account.enabled ? 'Account disabled' : 'Account enabled', account.name);
    },
    onError: (err, account) => {
      toast.error(
        `Update failed for ${account.name}`,
        err instanceof ApiError ? err.message : 'Unable to update account status',
      );
    },
    onSettled: (_data, _err, account) => {
      setTogglingIds((prev) => {
        const next = { ...prev };
        delete next[account.id];
        return next;
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (account: Account) => api.deleteAccount(account.id),
    onSuccess: async (_data, account) => {
      setRemoving(null);
      setRemoveError(null);
      await invalidateFleetAndAccounts();
      toast.success('Account removed', account.name);
    },
    onError: (err) => {
      const msg = err instanceof ApiError ? err.message : 'Failed to remove account';
      setRemoveError(msg);
      toast.error('Remove failed', msg);
    },
  });

  const handleSaved = React.useCallback(
    async (info: AccountSavedInfo) => {
      await invalidateFleetAndAccounts();
      if (info.kind === 'bulk' && info.bulkResult) {
        if (info.bulkResult.failed > 0 && info.bulkResult.created === 0) {
          toast.warning(info.title, info.description);
        } else if (info.bulkResult.created === 0 && info.bulkResult.skipped > 0) {
          toast.info(info.title, info.description);
        } else {
          toast.success(info.title, info.description);
        }
        return;
      }
      toast.success(info.title, info.description);
    },
    [invalidateFleetAndAccounts, toast],
  );

  const openAdd = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (account: Account) => {
    setEditing(account);
    setDialogOpen(true);
  };

  const openRemove = (account: Account) => {
    setRemoveError(null);
    setRemoving(account);
  };

  const accounts = accountsQuery.data?.accounts ?? [];
  const seedMode = accountsQuery.data?.seedMode ?? 'sync';
  const events = activityQuery.data?.events ?? [];

  return (
    <div className="space-y-6">
      <PageHeader>
        <PageHeaderRow>
          <PageHeaderHeading>
            <PageHeaderTitle>Connected Accounts</PageHeaderTitle>
            <PageHeaderDescription className="flex flex-wrap items-center gap-1.5">
              <span>
                Encrypted with AES-256-GCM (APP_KEY) · Zero-Export write-only · Seed mode:
              </span>
              <Badge variant="neutral" className="font-mono">
                {seedMode}
              </Badge>
            </PageHeaderDescription>
          </PageHeaderHeading>
          <PageHeaderActions>
            <Button variant="primary" icon={<PlusIcon aria-hidden />} onClick={openAdd}>
              Add / Bulk Import
            </Button>
          </PageHeaderActions>
        </PageHeaderRow>
      </PageHeader>

      {accountsQuery.isError && (
        <Alert variant="destructive" title="Failed to load accounts">
          {accountsQuery.error instanceof ApiError
            ? accountsQuery.error.message
            : 'Unable to fetch connected accounts.'}
        </Alert>
      )}

      {accountsQuery.isPending ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {[0, 1].map((idx) => (
            <LayerCard key={idx}>
              <LayerCard.Secondary>
                <Skeleton className="h-4 w-36" />
              </LayerCard.Secondary>
              <LayerCard.Primary className="space-y-3">
                <Skeleton className="h-3.5 w-52" />
                <Skeleton className="h-16 w-full" />
                <div className="flex justify-between pt-2">
                  <Skeleton className="h-8 w-20" />
                  <div className="flex gap-2">
                    <Skeleton className="h-8 w-16" />
                    <Skeleton className="h-8 w-16" />
                  </div>
                </div>
              </LayerCard.Primary>
            </LayerCard>
          ))}
        </div>
      ) : accounts.length === 0 ? (
        <Empty
          icon={<KeyIcon aria-hidden />}
          title="No Accounts Configured"
          description="Add your first InstaBox API key or use Bulk Import (CSV / JSON / YAML)."
        >
          <Button variant="primary" icon={<PlusIcon aria-hidden />} onClick={openAdd}>
            Add Account
          </Button>
        </Empty>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {accounts.map((account) => (
            <AccountCard
              key={account.id}
              account={account}
              syncing={Boolean(syncingIds[account.id])}
              toggling={Boolean(togglingIds[account.id])}
              onSync={(acc) => syncMutation.mutate(acc)}
              onToggleEnabled={(acc) => toggleMutation.mutate(acc)}
              onEdit={openEdit}
              onRemove={openRemove}
            />
          ))}
        </div>
      )}

      <LayerCard>
        <LayerCard.Secondary className="justify-between">
          <div className="flex items-center gap-2 text-foreground">
            <PulseIcon className="size-4 text-primary" aria-hidden />
            <h2 className="text-sm font-semibold">Recent Fleet Activity</h2>
          </div>
          {events.length > 0 && (
            <Badge variant="neutral" className="font-mono tabular-nums">
              {events.length}
            </Badge>
          )}
        </LayerCard.Secondary>

        <LayerCard.Primary className="gap-0 p-0">
          {activityQuery.isPending ? (
            <div className="space-y-2 p-4">
              <Skeleton className="h-5 w-full" />
              <Skeleton className="h-5 w-5/6" />
              <Skeleton className="h-5 w-2/3" />
            </div>
          ) : activityQuery.isError ? (
            <div className="p-4">
              <Alert variant="destructive" title="Failed to load activity">
                {activityQuery.error instanceof ApiError
                  ? activityQuery.error.message
                  : 'Unable to fetch recent fleet activity.'}
              </Alert>
            </div>
          ) : events.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-muted-foreground">
              No recent activity recorded yet.
            </div>
          ) : (
            <ScrollArea className="max-h-72">
              <ul className="divide-y divide-border">
                {events.map((ev) => (
                  <li
                    key={ev.id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Badge
                        variant={activityBadgeVariant(ev.eventType)}
                        className="font-mono uppercase"
                      >
                        {ev.eventType}
                      </Badge>
                      <span className="truncate text-foreground" title={ev.detail}>
                        {ev.detail}
                      </span>
                    </div>
                    <time
                      dateTime={ev.createdAt}
                      className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums"
                    >
                      {formatRelativeTime(ev.createdAt)}
                    </time>
                  </li>
                ))}
              </ul>
            </ScrollArea>
          )}
        </LayerCard.Primary>
      </LayerCard>

      <AccountDialog
        open={dialogOpen}
        onOpenChange={(next) => {
          setDialogOpen(next);
          if (!next) setEditing(null);
        }}
        editing={editing}
        onSaved={handleSaved}
      />

      <RemoveAccountDialog
        account={removing}
        open={Boolean(removing)}
        onOpenChange={(next) => {
          if (!next) {
            setRemoving(null);
            setRemoveError(null);
          }
        }}
        isDeleting={deleteMutation.isPending}
        errorMessage={removeError}
        onConfirm={() => {
          if (!removing) return;
          deleteMutation.mutate(removing);
        }}
      />
    </div>
  );
}
