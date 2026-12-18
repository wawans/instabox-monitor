import {
  ArrowsClockwiseIcon,
  CheckCircleIcon,
  FireIcon,
  LockIcon,
  PauseIcon,
  ShieldWarningIcon,
  SquareIcon,
  WarningIcon,
  WifiSlashIcon,
  XCircleIcon,
} from '@phosphor-icons/react';
import type * as React from 'react';
import { Badge } from '@/components/ui/badge';
import type { Account, CommandJobTarget, FleetMachine, Machine, VMLiveTelemetry } from '@/types/instabox';

export function VMStateBadge({ state }: { state: string }) {
  switch (state) {
    case 'running':
      return (
        <Badge variant="success" appearance="dot">
          running
        </Badge>
      );
    case 'suspended':
      return (
        <Badge variant="warning" icon={<PauseIcon aria-hidden />}>
          suspended
        </Badge>
      );
    case 'stopped':
      return (
        <Badge variant="neutral" icon={<SquareIcon aria-hidden />}>
          stopped
        </Badge>
      );
    case 'error':
      return (
        <Badge variant="danger" icon={<WarningIcon aria-hidden />}>
          error
        </Badge>
      );
    default:
      return (
        <Badge variant="info" icon={<ArrowsClockwiseIcon className="animate-spin" aria-hidden />}>
          {state}
        </Badge>
      );
  }
}

export function AccountStatusBadge({ account }: { account: Pick<Account, 'enabled' | 'lastSyncStatus'> }) {
  if (account.lastSyncStatus === 'key_error') {
    return (
      <Badge variant="warning" icon={<ShieldWarningIcon aria-hidden />}>
        Key Error
      </Badge>
    );
  }
  if (account.lastSyncStatus === 'auto_disabled') {
    return (
      <Badge variant="danger" icon={<ShieldWarningIcon aria-hidden />}>
        Auto-Disabled (401)
      </Badge>
    );
  }
  if (!account.enabled) {
    return <Badge variant="neutral">Disabled</Badge>;
  }
  switch (account.lastSyncStatus) {
    case 'ok':
      return (
        <Badge variant="success" appearance="dot">
          Healthy
        </Badge>
      );
    case 'rate_limited':
      return <Badge variant="warning">Rate Limited (429)</Badge>;
    case 'auth_error':
      return <Badge variant="danger">Auth Error (401)</Badge>;
    case 'permission_error':
      return <Badge variant="warning">Missing Scope (403)</Badge>;
    case 'pending':
      return (
        <Badge variant="info" icon={<ArrowsClockwiseIcon className="animate-spin" aria-hidden />}>
          Syncing…
        </Badge>
      );
    default:
      return <Badge variant="danger">Sync Error</Badge>;
  }
}

export function VMWarningBadges({
  vm,
  liveMetrics,
}: {
  vm: Machine | FleetMachine;
  liveMetrics?: VMLiveTelemetry;
}) {
  const badges: React.ReactNode[] = [];

  if (vm.oomKills > 0) {
    badges.push(
      <Badge
        key="oom"
        variant="danger"
        icon={<FireIcon aria-hidden />}
        title={vm.lastOom ? `Last OOM: ${vm.lastOom.process} (PID ${vm.lastOom.pid})` : undefined}
      >
        {vm.oomKills} OOM
      </Badge>,
    );
  }

  if (vm.abuseLock || vm.cooldownReason) {
    badges.push(
      <Badge key="lock" variant="danger" icon={<LockIcon aria-hidden />}>
        {vm.abuseLock ? 'Abuse Lock' : vm.cooldownReason}
      </Badge>,
    );
  }

  if (vm.runtime?.hostUnreachable) {
    badges.push(
      <Badge key="host" variant="danger" icon={<WifiSlashIcon aria-hidden />}>
        Host Unreachable
      </Badge>,
    );
  }

  const diskLevel = liveMetrics?.diskWarning?.level ?? liveMetrics?.diskLevel;
  if (diskLevel && diskLevel !== 'ok') {
    const isCrit = diskLevel === 'critical' || diskLevel === 'full';
    const pct = liveMetrics?.diskWarning?.usedPct ?? liveMetrics?.diskUsedPct;
    badges.push(
      <Badge key="disk" variant={isCrit ? 'danger' : 'warning'} icon={<WarningIcon aria-hidden />}>
        Disk {diskLevel}
        {pct !== undefined ? ` (${Math.round(pct)}%)` : ''}
      </Badge>,
    );
  }

  if (badges.length === 0) return null;
  return <div className="mt-1 flex flex-wrap gap-1">{badges}</div>;
}

export function JobStatusBadge({ status, label }: { status: string; label?: string }) {
  const text = label ?? status;
  switch (status) {
    case 'running':
    case 'waking':
      return (
        <Badge variant="info" icon={<ArrowsClockwiseIcon className="animate-spin" aria-hidden />}>
          {text}
        </Badge>
      );
    case 'completed':
    case 'succeeded':
      return (
        <Badge variant="success" icon={<CheckCircleIcon aria-hidden />}>
          {text}
        </Badge>
      );
    case 'partial_failed':
      return (
        <Badge variant="warning" icon={<WarningIcon aria-hidden />}>
          {text}
        </Badge>
      );
    case 'failed':
      return (
        <Badge variant="danger" icon={<XCircleIcon aria-hidden />}>
          {text}
        </Badge>
      );
    default:
      return <Badge variant="neutral">{text}</Badge>;
  }
}

export function formatTargetStatusLabel(t: CommandJobTarget): string {
  if (t.status === 'succeeded') return `exit ${t.exitCode ?? 0}`;
  if (t.status === 'failed') {
    if (t.timedOut) return 'timed out';
    if (t.oomKilled) return 'OOM killed';
    if (t.exitCode !== undefined && t.exitCode !== null) return `exit ${t.exitCode}`;
    return 'failed';
  }
  return t.status;
}
