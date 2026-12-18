import {
  ArrowsClockwiseIcon,
  PencilSimpleIcon,
  PowerIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { AccountStatusBadge } from '@/components/app/StatusBadges';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { LayerCard } from '@/components/ui/layer-card';
import { Meter } from '@/components/ui/meter';
import { formatRelativeTime } from '@/lib/format';
import type { Account, Org } from '@/types/instabox';

export interface AccountCardProps {
  account: Account;
  syncing?: boolean;
  toggling?: boolean;
  onSync: (account: Account) => void;
  onToggleEnabled: (account: Account) => void;
  onEdit: (account: Account) => void;
  onRemove: (account: Account) => void;
}

function quotaMeterVariant(used: number, max: number): 'primary' | 'warning' | 'destructive' {
  if (max <= 0) return 'primary';
  const ratio = used / max;
  if (ratio >= 0.9) return 'destructive';
  if (ratio >= 0.75) return 'warning';
  return 'primary';
}

function OrgQuotaBlock({ org }: { org: Org }) {
  const mUsed = org.usage?.machines ?? 0;
  const mMax = org.limits?.maxMachines || org.limits?.freeSandboxes || 0;
  const rUsed = org.usage?.running ?? 0;
  const rMax = org.limits?.maxRunning ?? 0;
  const diskGiB = org.usage?.allocatedDiskGiB ?? 0;
  const maxStoredGiB = org.limits?.maxStoredGiB ?? 0;

  const hasMeters = mMax > 0 || rMax > 0 || maxStoredGiB > 0;
  const showUnboundedVMs = mMax <= 0;
  const showUnboundedRunning = rMax <= 0;
  const showUnboundedDisk = maxStoredGiB <= 0 && diskGiB > 0;
  const hasUnbounded = showUnboundedVMs || showUnboundedRunning || showUnboundedDisk;

  return (
    <div className="space-y-2 rounded-md bg-recessed p-3 ring-1 ring-border">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-xs font-semibold text-foreground">{org.name}</span>
        {org.tier && (
          <Badge variant="info" className="font-mono uppercase">
            {org.tier}
          </Badge>
        )}
      </div>

      {hasMeters && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {mMax > 0 && (
            <Meter
              value={Math.min(mUsed, mMax)}
              min={0}
              max={mMax}
              variant={quotaMeterVariant(mUsed, mMax)}
              label="VMs"
              customValue={`${mUsed}/${mMax}`}
              className="gap-1 [&_[data-slot=meter-label]]:text-xs [&_[data-slot=meter-label]]:text-muted-foreground [&_[data-slot=meter-track]]:h-1.5 [&_[data-slot=meter-value]]:font-mono"
            />
          )}
          {rMax > 0 && (
            <Meter
              value={Math.min(rUsed, rMax)}
              min={0}
              max={rMax}
              variant={quotaMeterVariant(rUsed, rMax)}
              label="Running"
              customValue={`${rUsed}/${rMax}`}
              className="gap-1 [&_[data-slot=meter-label]]:text-xs [&_[data-slot=meter-label]]:text-muted-foreground [&_[data-slot=meter-track]]:h-1.5 [&_[data-slot=meter-value]]:font-mono"
            />
          )}
          {maxStoredGiB > 0 && (
            <Meter
              value={Math.min(diskGiB, maxStoredGiB)}
              min={0}
              max={maxStoredGiB}
              variant={quotaMeterVariant(diskGiB, maxStoredGiB)}
              label="Disk"
              customValue={`${diskGiB}/${maxStoredGiB} GiB`}
              className="gap-1 [&_[data-slot=meter-label]]:text-xs [&_[data-slot=meter-label]]:text-muted-foreground [&_[data-slot=meter-track]]:h-1.5 [&_[data-slot=meter-value]]:font-mono"
            />
          )}
        </div>
      )}

      {hasUnbounded && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs text-muted-foreground tabular-nums">
          {showUnboundedVMs && <span>VMs: {mUsed}</span>}
          {showUnboundedRunning && <span>Running: {rUsed}</span>}
          {showUnboundedDisk && <span>Disk: {diskGiB} GiB</span>}
        </div>
      )}
    </div>
  );
}

export function AccountCard({
  account,
  syncing = false,
  toggling = false,
  onSync,
  onToggleEnabled,
  onEdit,
  onRemove,
}: AccountCardProps) {
  const permissionLabel = account.readOnly
    ? 'Read-Only'
    : account.writeCapable === false
      ? 'Scope Read-Only'
      : 'Read+Write';

  return (
    <LayerCard>
      <LayerCard.Secondary className="flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h2 className="truncate text-sm font-semibold text-foreground">{account.name}</h2>
          <Badge variant={account.source === 'seed' ? 'info' : 'neutral'}>
            {account.source === 'seed' ? 'Config' : 'UI'}
          </Badge>
          <Badge variant={account.canWrite ? 'success' : 'neutral'}>{permissionLabel}</Badge>
        </div>
        <AccountStatusBadge account={account} />
      </LayerCard.Secondary>

      <LayerCard.Primary className="flex-1 justify-between gap-4">
        <div className="space-y-3">
          <div className="font-mono text-xs text-muted-foreground tabular-nums">
            {account.keyHint}
            {account.userLogin ? ` · @${account.userLogin}` : ''}
            {account.lastSyncAt ? ` · synced ${formatRelativeTime(account.lastSyncAt)}` : ''}
          </div>

          {account.lastSyncStatus === 'auto_disabled' && (
            <Banner
              variant="error"
              size="sm"
              title={`Auto-Disabled (${account.consecutiveAuthFailures}/${account.maxAuthFailures} auth failures)`}
              description={account.disabledReason || account.lastError}
              action={
                <Banner.Action onClick={() => onEdit(account)}>Update Key</Banner.Action>
              }
            />
          )}

          {account.lastSyncStatus === 'key_error' && (
            <Banner
              variant="alert"
              size="sm"
              title="APP_KEY Decryption Error"
              description="Poller paused; cached snapshot preserved. Re-enter API key or restore original APP_KEY."
              action={
                <Banner.Action onClick={() => onEdit(account)}>Re-enter Key</Banner.Action>
              }
            />
          )}

          {account.lastError &&
            account.lastSyncStatus !== 'auto_disabled' &&
            account.lastSyncStatus !== 'key_error' && (
              <Alert variant="destructive" className="py-2 text-xs">
                <span className="font-mono break-words">{account.lastError}</span>
              </Alert>
            )}

          {account.orgs.length > 0 && (
            <div className="space-y-2 border-t border-border pt-3">
              {account.orgs.map((org) => (
                <OrgQuotaBlock key={org.id} org={org} />
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <Button
            size="sm"
            variant="secondary"
            loading={toggling}
            icon={<PowerIcon aria-hidden />}
            onClick={() => onToggleEnabled(account)}
          >
            {account.enabled ? 'Disable' : 'Enable'}
          </Button>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              size="sm"
              variant="secondary"
              disabled={!account.enabled}
              loading={syncing}
              icon={<ArrowsClockwiseIcon aria-hidden />}
              onClick={() => onSync(account)}
            >
              {syncing ? 'Syncing…' : 'Sync'}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              icon={<PencilSimpleIcon aria-hidden />}
              onClick={() => onEdit(account)}
            >
              Edit
            </Button>
            <Button
              size="sm"
              variant="secondary-destructive"
              icon={<TrashIcon aria-hidden />}
              onClick={() => onRemove(account)}
            >
              Remove
            </Button>
          </div>
        </div>
      </LayerCard.Primary>
    </LayerCard>
  );
}
