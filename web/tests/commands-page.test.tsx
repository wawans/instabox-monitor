import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { CommandsPage } from '@/features/commands/CommandsPage';
import {
  computeInitialExpandedKeys,
  reduceCommandStreamEvent,
} from '@/hooks/useCommandStream';
import { api } from '@/lib/api';
import type {
  Account,
  CommandJob,
  CommandJobTarget,
  FleetMachine,
  FleetResponse,
  SavedCommandSummary,
} from '@/types/instabox';
import { renderWithProviders } from './test-utils';

class MockEventSource {
  static instances: MockEventSource[] = [];
  url: string;
  closed = false;
  onerror: ((ev: Event) => void) | null = null;
  private listeners = new Map<string, Set<EventListener>>();

  constructor(url: string) {
    this.url = url;
    MockEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: EventListener) {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(listener);
  }

  removeEventListener(type: string, listener: EventListener) {
    this.listeners.get(type)?.delete(listener);
  }

  emit(type: string, payload: unknown) {
    const ev = new MessageEvent(type, { data: JSON.stringify(payload) });
    for (const listener of this.listeners.get(type) ?? []) {
      listener(ev);
    }
  }

  close() {
    this.closed = true;
  }
}

const ACCOUNTS: Account[] = [
  {
    id: 'acc-1',
    name: 'Prod Account',
    baseUrl: 'https://api.instabox.test',
    keyHint: 'ib_••••1234',
    enabled: true,
    readOnly: false,
    writeCapable: true,
    canWrite: true,
    source: 'ui',
    userLogin: 'ops',
    userEmail: 'ops@example.com',
    orgs: [],
    lastSyncAt: '2026-12-18T03:00:00Z',
    lastSyncStatus: 'ok',
    lastError: '',
    consecutiveAuthFailures: 0,
    maxAuthFailures: 3,
    disabledReason: '',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-12-18T03:00:00Z',
  },
  {
    id: 'acc-2',
    name: 'ReadOnly Account',
    baseUrl: 'https://api.instabox.test',
    keyHint: 'ib_••••5678',
    enabled: true,
    readOnly: true,
    writeCapable: false,
    canWrite: false,
    source: 'seed',
    userLogin: 'viewer',
    userEmail: 'viewer@example.com',
    orgs: [],
    lastSyncAt: '2026-12-18T03:00:00Z',
    lastSyncStatus: 'ok',
    lastError: '',
    consecutiveAuthFailures: 0,
    maxAuthFailures: 3,
    disabledReason: '',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-12-18T03:00:00Z',
  },
];

const MACHINES: FleetMachine[] = [
  {
    id: 'vm-1',
    name: 'web-prod-01',
    orgId: 'org-1',
    state: 'running',
    free: false,
    createdAt: '2026-01-01T00:00:00Z',
    suspendable: true,
    oomKills: 0,
    spec: { vcpus: 4, memMiB: 4096 },
    accountId: 'acc-1',
    accountName: 'Prod Account',
    accountSource: 'ui',
    accountStatus: 'ok',
    orgName: 'Default',
    canWrite: true,
    readOnly: false,
    portsCount: 1,
    snapshotStale: false,
  },
  {
    id: 'vm-2',
    name: 'worker-stopped-02',
    orgId: 'org-1',
    state: 'stopped',
    free: false,
    createdAt: '2026-01-01T00:00:00Z',
    suspendable: true,
    oomKills: 0,
    spec: { vcpus: 2, memMiB: 2048 },
    accountId: 'acc-1',
    accountName: 'Prod Account',
    accountSource: 'ui',
    accountStatus: 'ok',
    orgName: 'Default',
    canWrite: true,
    readOnly: false,
    portsCount: 0,
    snapshotStale: false,
  },
  {
    id: 'vm-3',
    name: 'audit-ro-03',
    orgId: 'org-2',
    state: 'running',
    free: false,
    createdAt: '2026-01-01T00:00:00Z',
    suspendable: true,
    oomKills: 0,
    spec: { vcpus: 2, memMiB: 2048 },
    accountId: 'acc-2',
    accountName: 'ReadOnly Account',
    accountSource: 'seed',
    accountStatus: 'ok',
    orgName: 'Audit',
    canWrite: false,
    readOnly: true,
    portsCount: 0,
    snapshotStale: false,
  },
];

const FLEET_RESPONSE: FleetResponse = {
  summary: {
    totalVMs: 3,
    runningVMs: 2,
    suspendedVMs: 0,
    stoppedVMs: 1,
    transitioningVMs: 0,
    errorVMs: 0,
    totalAccounts: 2,
    healthyAccounts: 2,
    degradedAccounts: 0,
    autoDisabledAccounts: 0,
    keyErrorAccounts: 0,
    runningVCPUs: 6,
    runningMemMiB: 6144,
    totalVCPUs: 8,
    totalMemMiB: 8192,
    totalDiskGiB: 100,
    alertCount: 0,
    oomAlertCount: 0,
    diskAlertCount: 0,
    lockAlertCount: 0,
    unreachableCount: 0,
  },
  accounts: ACCOUNTS,
  machines: MACHINES,
  pollIntervalSeconds: 30,
  metricsPollIntervalSeconds: 60,
  generatedAt: '2026-12-18T03:00:00Z',
};

const HISTORICAL_JOB: CommandJob = {
  id: 'job-hist-1',
  cmd: 'uptime && df -h',
  cwd: '/data/app',
  envNames: ['API_TOKEN'],
  timeoutSeconds: 90,
  wakeBeforeRun: true,
  pinned: false,
  status: 'partial_failed',
  totalTargets: 3,
  succeededCount: 1,
  failedCount: 1,
  skippedCount: 1,
  createdAt: '2026-12-18T02:55:00Z',
  startedAt: '2026-12-18T02:55:01Z',
  finishedAt: '2026-12-18T02:55:10Z',
  targets: [
    {
      id: 1,
      jobId: 'job-hist-1',
      accountId: 'acc-1',
      accountName: 'Prod Account',
      machineId: 'vm-1',
      machineName: 'web-prod-01',
      initialState: 'running',
      status: 'succeeded',
      exitCode: 0,
      stdout: '\u001b[32mup 4 days\u001b[0m\n',
      stderr: '',
    },
    {
      id: 2,
      jobId: 'job-hist-1',
      accountId: 'acc-2',
      accountName: 'ReadOnly Account',
      machineId: 'vm-3',
      machineName: 'audit-ro-03',
      initialState: 'running',
      status: 'skipped',
      error: 'Account is read-only',
    },
    {
      id: 3,
      jobId: 'job-hist-1',
      accountId: 'acc-1',
      accountName: 'Prod Account',
      machineId: 'vm-deleted',
      machineName: 'ephemeral-gone-99',
      initialState: 'running',
      status: 'failed',
      exitCode: 1,
      stderr: 'command failed\n',
      truncated: true,
    },
  ],
};

const SAVED_SUMMARY: SavedCommandSummary = {
  cmd: 'uptime && df -h',
  cwd: '/data/app',
  envNames: ['API_TOKEN'],
  timeoutSeconds: 90,
  wakeBeforeRun: true,
  pinned: true,
  runCount: 4,
  latestJobId: 'job-hist-1',
  latestStatus: 'partial_failed',
  lastRunAt: '2026-12-18T02:55:00Z',
  targets: HISTORICAL_JOB.targets ?? [],
};

describe('reduceCommandStreamEvent', () => {
  const baseTarget: CommandJobTarget = {
    id: 10,
    jobId: 'job-sse-1',
    accountId: 'acc-1',
    accountName: 'Prod Account',
    machineId: 'vm-1',
    machineName: 'web-prod-01',
    initialState: 'running',
    status: 'queued',
    stdout: '',
    stderr: '',
  };

  const baseJob: CommandJob = {
    id: 'job-sse-1',
    cmd: 'echo hello',
    timeoutSeconds: 120,
    wakeBeforeRun: false,
    pinned: false,
    status: 'running',
    totalTargets: 1,
    succeededCount: 0,
    failedCount: 0,
    skippedCount: 0,
    createdAt: '2026-12-18T03:00:00Z',
    startedAt: '2026-12-18T03:00:01Z',
    targets: [baseTarget],
  };

  it('reduces snapshot, target_status, chunk (stdout/stderr), and job_status events', () => {
    const snap = reduceCommandStreamEvent(null, {
      event: 'snapshot',
      job: baseJob,
    });
    expect(snap.job?.id).toBe('job-sse-1');
    expect(snap.terminal).toBe(false);

    const running = reduceCommandStreamEvent(snap.job, {
      event: 'target_status',
      targetKey: 'acc-1:vm-1',
      target: { ...baseTarget, status: 'running' },
    });
    expect(running.job?.targets?.[0].status).toBe('running');
    expect(running.autoExpandKey).toBe('acc-1:vm-1');

    const outChunk = reduceCommandStreamEvent(running.job, {
      event: 'chunk',
      targetKey: 'acc-1:vm-1',
      stream: 'stdout',
      data: 'hello ',
    });
    const outChunk2 = reduceCommandStreamEvent(outChunk.job, {
      event: 'chunk',
      targetKey: 'acc-1:vm-1',
      stream: 'stdout',
      data: 'world\n',
    });
    const errChunk = reduceCommandStreamEvent(outChunk2.job, {
      event: 'chunk',
      targetKey: 'acc-1:vm-1',
      stream: 'stderr',
      data: 'minor warning\n',
    });
    expect(errChunk.job?.targets?.[0].stdout).toBe('hello world\n');
    expect(errChunk.job?.targets?.[0].stderr).toBe('minor warning\n');

    // target_status preserves accumulated stdout/stderr
    const targetDone = reduceCommandStreamEvent(errChunk.job, {
      event: 'target_status',
      targetKey: 'acc-1:vm-1',
      target: { ...baseTarget, status: 'succeeded', exitCode: 0 },
    });
    expect(targetDone.job?.targets?.[0].status).toBe('succeeded');
    expect(targetDone.job?.targets?.[0].stdout).toBe('hello world\n');
    expect(targetDone.job?.targets?.[0].stderr).toBe('minor warning\n');
    expect(targetDone.autoExpandKey).toBeUndefined();

    // job_status marks terminal and preserves per-target buffers
    const finished = reduceCommandStreamEvent(targetDone.job, {
      event: 'job_status',
      job: {
        ...baseJob,
        status: 'completed',
        succeededCount: 1,
        targets: undefined,
      },
    });
    expect(finished.terminal).toBe(true);
    expect(finished.job?.status).toBe('completed');
    expect(finished.job?.succeededCount).toBe(1);
    expect(finished.job?.targets?.[0].stdout).toBe('hello world\n');
  });

  it('computes initial expanded keys for single-target, active, and failed targets', () => {
    expect(computeInitialExpandedKeys(HISTORICAL_JOB)).toEqual(['acc-1:vm-deleted']);
    expect(computeInitialExpandedKeys(baseJob)).toEqual(['acc-1:vm-1']);
  });
});

describe('CommandsPage', () => {
  const originalEventSource = globalThis.EventSource;

  beforeEach(() => {
    MockEventSource.instances = [];
    globalThis.EventSource = MockEventSource as unknown as typeof EventSource;
    vi.spyOn(api, 'getFleet').mockResolvedValue(FLEET_RESPONSE);
    vi.spyOn(api, 'listCommandJobs').mockImplementation(async (opts) => {
      if (opts?.view === 'saved') {
        return { saved: [SAVED_SUMMARY], activeJobIds: [] };
      }
      return { jobs: [HISTORICAL_JOB], activeJobIds: [] };
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.EventSource = originalEventSource;
  });

  it('pre-selects targets from URL ?targets= deep link and passes axe accessibility checks', async () => {
    const { container } = renderWithProviders(<CommandsPage />, {
      initialEntries: ['/commands?targets=acc-1:vm-1,acc-1:vm-2'],
    });

    await waitFor(() => {
      expect(screen.getByText('web-prod-01')).toBeInTheDocument();
    });

    const vm1Checkbox = screen.getByRole('checkbox', { name: /web-prod-01/i });
    const vm2Checkbox = screen.getByRole('checkbox', { name: /worker-stopped-02/i });
    const vm3Checkbox = screen.getByRole('checkbox', { name: /audit-ro-03/i });

    expect(vm1Checkbox).toHaveAttribute('aria-checked', 'true');
    expect(vm2Checkbox).toHaveAttribute('aria-checked', 'true');
    expect(vm3Checkbox).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('button', { name: /Run on 2 VMs/i })).toBeEnabled();
    expect(screen.getByText(/1 running, 1 stopped\/suspended -> skip/i)).toBeInTheDocument();

    // Emit SSE snapshot so live OutputViewer + Accordion is also verified by axe
    await waitFor(() => {
      expect(MockEventSource.instances.length).toBeGreaterThan(0);
    });
    act(() => {
      MockEventSource.instances[0].emit('snapshot', {
        event: 'snapshot',
        job: HISTORICAL_JOB,
      });
    });

    await waitFor(() => {
      expect(screen.getByText('command failed')).toBeInTheDocument();
    });
    expect(
      screen.getByText('Output exceeded buffer limit and was truncated.'),
    ).toBeInTheDocument();

    expect(await axe(container)).toHaveNoViolations();
  });

  it('supports target search filtering and Select Running bulk action', async () => {
    const user = userEvent.setup();
    renderWithProviders(<CommandsPage />, { initialEntries: ['/commands'] });

    await waitFor(() => {
      expect(screen.getByText('web-prod-01')).toBeInTheDocument();
      expect(screen.getByText('worker-stopped-02')).toBeInTheDocument();
      expect(screen.getByText('audit-ro-03')).toBeInTheDocument();
    });

    // Select Running picks only writable running VMs (vm-1, NOT stopped vm-2 or read-only vm-3)
    await user.click(screen.getByRole('button', { name: 'Select Running' }));
    expect(screen.getByRole('button', { name: /Run on 1 VM$/i })).toBeEnabled();
    expect(screen.getByRole('checkbox', { name: /web-prod-01/i })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByRole('checkbox', { name: /worker-stopped-02/i })).toHaveAttribute(
      'aria-checked',
      'false',
    );

    // Filter target picker by search query
    const searchInput = screen.getByLabelText('Filter target VMs');
    await user.type(searchInput, 'worker');
    expect(screen.getByText('worker-stopped-02')).toBeInTheDocument();
    expect(screen.queryByText('web-prod-01')).not.toBeInTheDocument();

    // Select All selects filtered writable targets
    await user.click(screen.getByRole('button', { name: 'Select All' }));
    expect(screen.getByRole('checkbox', { name: /worker-stopped-02/i })).toHaveAttribute(
      'aria-checked',
      'true',
    );

    // Clear resets selection
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByRole('button', { name: /Run on 0 VMs/i })).toBeDisabled();
  });

  it('toggles Wake & Run and Advanced Zero-Leak controls, and submits command with Ctrl+Enter', async () => {
    const user = userEvent.setup();
    const createSpy = vi.spyOn(api, 'createCommandJob').mockResolvedValueOnce({
      ...HISTORICAL_JOB,
      id: 'job-new-42',
      cmd: 'df -h',
      status: 'running',
    });

    renderWithProviders(<CommandsPage />, {
      initialEntries: ['/commands?targets=acc-1:vm-2'],
    });

    await waitFor(() => {
      expect(screen.getByText(/0 running, 1 stopped\/suspended -> skip/i)).toBeInTheDocument();
    });

    // Toggle Wake & Run switch
    const wakeSwitch = screen.getByRole('switch', { name: /Wake & Run/i });
    await user.click(wakeSwitch);
    expect(wakeSwitch).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText(/0 running, 1 will wake/i)).toBeInTheDocument();

    // Expand Advanced (envs & stdin) Collapsible
    await user.click(screen.getByRole('button', { name: /Advanced \(envs & stdin\)/i }));
    expect(
      screen.getByText(/Zero-Leak: Environment variable values and stdin are never persisted/i),
    ).toBeInTheDocument();

    // Insert DEBIAN_FRONTEND=noninteractive and enter stdin
    await user.click(screen.getByRole('button', { name: '+ DEBIAN_FRONTEND=noninteractive' }));
    const envsArea = screen.getByLabelText(/Environment Variables/i);
    expect(envsArea).toHaveValue('DEBIAN_FRONTEND=noninteractive');

    const stdinArea = screen.getByLabelText(/Stdin/i);
    await user.type(stdinArea, 'yes\n');

    // Click df -h quick preset
    await user.click(screen.getByRole('button', { name: 'df -h' }));
    const cmdArea = screen.getByLabelText(/Shell Command/i);
    expect(cmdArea).toHaveValue('df -h');

    // Submit with Ctrl+Enter
    fireEvent.keyDown(cmdArea, { key: 'Enter', ctrlKey: true });

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith({
        cmd: 'df -h',
        cwd: undefined,
        envs: { DEBIAN_FRONTEND: 'noninteractive' },
        stdin: 'yes\n',
        timeoutSeconds: 120,
        wakeBeforeRun: true,
        targets: [{ accountId: 'acc-1', machineId: 'vm-2' }],
      });
    });
  });

  it('shows excluded unavailable targets banner on Re-Run Same VMs and supports dismiss + New VMs', async () => {
    const user = userEvent.setup();
    renderWithProviders(<CommandsPage />, { initialEntries: ['/commands'] });

    await waitFor(() => {
      expect(screen.getByText('web-prod-01')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Same VMs \(3\)/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Same VMs \(3\)/i }));

    // Notice warns about read-only audit-ro-03 and missing ephemeral-gone-99
    const bannerText = await screen.findByText(/Excluded unavailable targets from previous run:/i);
    expect(bannerText.textContent).toContain('audit-ro-03 (account disabled or read-only)');
    expect(bannerText.textContent).toContain('ephemeral-gone-99 (no longer in fleet)');

    // Only vm-1 remains selected
    expect(screen.getByRole('button', { name: /Run on 1 VM$/i })).toBeEnabled();
    // Zero-Leak: envNames key is populated without value
    expect(screen.getByLabelText(/Environment Variables/i)).toHaveValue('API_TOKEN=');

    // Dismiss banner
    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(
      screen.queryByText(/Excluded unavailable targets from previous run:/i),
    ).not.toBeInTheDocument();

    // New VMs clears selection and prompts user
    await user.click(screen.getByRole('button', { name: /New VMs/i }));
    expect(
      screen.getByText(/Command loaded into composer — pick your new target VM\(s\) below\./i),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Run on 0 VMs/i })).toBeDisabled();
  });

  it('streams live SSE output into CommandOutputViewer and handles Cancel All & per-VM Stop', async () => {
    const user = userEvent.setup();
    const cancelJobSpy = vi.spyOn(api, 'cancelCommandJob').mockResolvedValue({ ok: true });
    const cancelTargetSpy = vi.spyOn(api, 'cancelCommandTarget').mockResolvedValue({ ok: true });
    const pinSpy = vi.spyOn(api, 'pinCommandJob').mockResolvedValue({ ok: true, pinned: true });

    const runningJob: CommandJob = {
      id: 'job-live-1',
      cmd: 'tail -f /var/log/syslog',
      timeoutSeconds: 120,
      wakeBeforeRun: false,
      pinned: false,
      status: 'running',
      totalTargets: 2,
      succeededCount: 0,
      failedCount: 0,
      skippedCount: 0,
      createdAt: '2026-12-18T03:10:00Z',
      startedAt: '2026-12-18T03:10:00Z',
      targets: [
        {
          id: 11,
          jobId: 'job-live-1',
          accountId: 'acc-1',
          accountName: 'Prod Account',
          machineId: 'vm-1',
          machineName: 'web-prod-01',
          initialState: 'running',
          status: 'running',
          stdout: '',
          stderr: '',
        },
        {
          id: 12,
          jobId: 'job-live-1',
          accountId: 'acc-1',
          accountName: 'Prod Account',
          machineId: 'vm-2',
          machineName: 'worker-stopped-02',
          initialState: 'stopped',
          status: 'skipped',
          error: 'VM stopped and wakeBeforeRun disabled',
        },
      ],
    };

    vi.spyOn(api, 'listCommandJobs').mockImplementation(async (opts) => {
      if (opts?.view === 'saved') return { saved: [], activeJobIds: ['job-live-1'] };
      return { jobs: [runningJob], activeJobIds: ['job-live-1'] };
    });

    const { container } = renderWithProviders(<CommandsPage />, {
      initialEntries: ['/commands'],
    });

    await waitFor(() => {
      expect(MockEventSource.instances.length).toBeGreaterThan(0);
    });

    const es = MockEventSource.instances[0];
    act(() => {
      es.emit('snapshot', { event: 'snapshot', job: runningJob });
      es.emit('chunk', {
        event: 'chunk',
        targetKey: 'acc-1:vm-1',
        stream: 'stdout',
        data: '\u001b[36mstream line 1\u001b[0m\n',
      });
      es.emit('chunk', {
        event: 'chunk',
        targetKey: 'acc-1:vm-1',
        stream: 'stderr',
        data: 'stderr notice\n',
      });
    });

    await waitFor(() => {
      expect(screen.getByText('stream line 1')).toBeInTheDocument();
      expect(screen.getByText('stderr notice')).toBeInTheDocument();
    });
    expect(
      screen.getByText(/Running in background on server/i),
    ).toBeInTheDocument();

    // Per-VM Stop button
    await user.click(screen.getByRole('button', { name: 'Stop' }));
    expect(cancelTargetSpy).toHaveBeenCalledWith('job-live-1', 'acc-1', 'vm-1');

    // Cancel All button
    await user.click(screen.getByRole('button', { name: 'Cancel All' }));
    expect(cancelJobSpy).toHaveBeenCalledWith('job-live-1');

    // Pin button in viewer header
    await user.click(screen.getByRole('button', { name: /^Pin$/i }));
    expect(pinSpy).toHaveBeenCalledWith('job-live-1', true);

    // Filter targets by Skipped and verify Expand All & Collapse All
    const filterGroup = screen.getByRole('group', { name: 'Filter targets by status' });
    await user.click(within(filterGroup).getByRole('button', { name: 'Skipped' }));
    await user.click(screen.getByRole('button', { name: 'Expand All' }));
    expect(screen.getByText('VM stopped and wakeBeforeRun disabled')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Collapse All' }));
    await waitFor(() => {
      expect(screen.queryByText('VM stopped and wakeBeforeRun disabled')).not.toBeInTheDocument();
    });

    expect(await axe(container)).toHaveNoViolations();
  });

  it('validates malformed env lines inline and supports Saved tab, Pin, and Delete actions', async () => {
    const user = userEvent.setup();
    const createSpy = vi.spyOn(api, 'createCommandJob');
    const deleteSpy = vi.spyOn(api, 'deleteCommandJob').mockResolvedValue({ ok: true });
    const pinSpy = vi.spyOn(api, 'pinCommandJob').mockResolvedValue({ ok: true, pinned: false });

    renderWithProviders(<CommandsPage />, {
      initialEntries: ['/commands?targets=acc-1:vm-1&job=job-hist-1'],
    });

    await waitFor(() => {
      expect(screen.getByText('web-prod-01')).toBeInTheDocument();
      expect(MockEventSource.instances[0]?.url).toBe('/api/commands/jobs/job-hist-1/stream');
    });

    // Enter invalid env line and submit -> inline destructive Alert, no API call
    await user.click(screen.getByRole('button', { name: /Advanced \(envs & stdin\)/i }));
    await user.type(screen.getByLabelText(/Environment Variables/i), 'INVALID_LINE');
    await user.click(screen.getByRole('button', { name: /Run on 1 VM$/i }));

    expect(
      await screen.findByText(/Invalid env line "INVALID_LINE" \(expected KEY=VALUE\)/i),
    ).toBeInTheDocument();
    expect(createSpy).not.toHaveBeenCalled();

    // Switch to Saved / Pinned tab and unpin
    await user.click(screen.getByRole('tab', { name: /Saved \/ Pinned \(1\)/i }));
    expect(screen.getByText('4x')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Unpin command' }));
    expect(pinSpy).toHaveBeenCalledWith('job-hist-1', false);

    // Switch back to Runs tab and delete historical run
    await user.click(screen.getByRole('tab', { name: /Runs \(1\)/i }));
    await user.click(screen.getByRole('button', { name: 'Delete run from history' }));
    expect(deleteSpy).toHaveBeenCalledWith('job-hist-1');
  });
});
