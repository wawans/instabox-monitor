import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { FleetPage } from '@/features/fleet/FleetPage';
import { api } from '@/lib/api';
import type { Account, FleetMachine, FleetResponse, WakeAllResponse } from '@/types/instabox';
import { renderWithProviders } from './test-utils';

function LocationProbe() {
  const loc = useLocation();
  return <output data-testid="location-probe">{`${loc.pathname}${loc.search}`}</output>;
}

function makeAccount(overrides: Partial<Account> = {}): Account {
  return {
    id: 'acc-1',
    name: 'Prod Account',
    baseUrl: 'https://api.instabox.example',
    keyHint: 'ibx_••••1234',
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
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-18T03:00:00Z',
    ...overrides,
  };
}

function makeMachine(overrides: Partial<FleetMachine> = {}): FleetMachine {
  return {
    id: 'vm-1',
    name: 'alpha-runner',
    orgId: 'org-alpha',
    orgName: 'Secret Org Alpha',
    state: 'running',
    free: false,
    createdAt: '2026-12-10T00:00:00Z',
    updatedAt: '2026-12-18T02:55:00Z',
    runStartedAt: '2026-12-18T01:00:00Z',
    suspendable: true,
    oomKills: 0,
    spec: {
      vcpus: 4,
      memMiB: 8192,
      persistentDiskGiB: 40,
    },
    accountId: 'acc-1',
    accountName: 'Prod Account',
    accountSource: 'ui',
    accountStatus: 'ok',
    canWrite: true,
    readOnly: false,
    portsCount: 2,
    snapshotStale: false,
    liveMetrics: {
      timestamp: '2026-12-18T03:00:00Z',
      cpuCount: 4,
      cpuUsedPct: 42,
      memUsed: 4096 * 1024 * 1024,
      memTotal: 8192 * 1024 * 1024,
      memUsedPct: 50,
      diskUsedPct: 35,
    },
    ...overrides,
  };
}

function makeFleetResponse(overrides: Partial<FleetResponse> = {}): FleetResponse {
  const accounts: Account[] = [
    makeAccount({ id: 'acc-1', name: 'Prod Account', lastSyncStatus: 'ok', readOnly: false }),
    makeAccount({
      id: 'acc-2',
      name: 'Readonly Audit',
      lastSyncStatus: 'ok',
      readOnly: true,
      canWrite: false,
      writeCapable: false,
    }),
    makeAccount({
      id: 'acc-3',
      name: 'Revoked Account',
      enabled: false,
      lastSyncStatus: 'auto_disabled',
      canWrite: false,
    }),
  ];

  const machines: FleetMachine[] = [
    makeMachine({
      id: 'vm-run',
      name: 'alpha-runner',
      orgId: 'org-alpha',
      orgName: 'Secret Org Alpha',
      state: 'running',
      accountId: 'acc-1',
      accountName: 'Prod Account',
      canWrite: true,
      portsCount: 2,
      metadata: { env: 'prod' },
    }),
    makeMachine({
      id: 'vm-stop',
      name: 'beta-worker',
      orgId: 'org-beta',
      orgName: 'Secret Org Beta',
      state: 'stopped',
      accountId: 'acc-1',
      accountName: 'Prod Account',
      canWrite: true,
      portsCount: 0,
      liveMetrics: undefined,
      spec: { vcpus: 2, memMiB: 4096, persistentDiskGiB: 20 },
    }),
    makeMachine({
      id: 'vm-susp',
      name: 'gamma-notebook',
      orgId: 'org-alpha',
      orgName: 'Secret Org Alpha',
      state: 'suspended',
      accountId: 'acc-1',
      accountName: 'Prod Account',
      canWrite: true,
      portsCount: 1,
      liveMetrics: undefined,
      spec: { vcpus: 8, memMiB: 16384, persistentDiskGiB: 80, gpus: 1, gpuType: 'L4' },
    }),
    makeMachine({
      id: 'vm-ro-stop',
      name: 'delta-readonly',
      orgId: 'org-beta',
      orgName: 'Secret Org Beta',
      state: 'stopped',
      accountId: 'acc-2',
      accountName: 'Readonly Audit',
      canWrite: false,
      readOnly: true,
      portsCount: 0,
      liveMetrics: undefined,
      snapshotStale: true,
      snapshotAt: '2026-12-18T02:00:00Z',
    }),
  ];

  return {
    summary: {
      totalVMs: 4,
      runningVMs: 1,
      suspendedVMs: 1,
      stoppedVMs: 2,
      transitioningVMs: 0,
      errorVMs: 0,
      totalAccounts: 3,
      healthyAccounts: 2,
      degradedAccounts: 1,
      autoDisabledAccounts: 1,
      keyErrorAccounts: 0,
      runningVCPUs: 4,
      runningMemMiB: 8192,
      totalVCPUs: 18,
      totalMemMiB: 36864,
      totalDiskGiB: 180,
      alertCount: 3,
      oomAlertCount: 1,
      diskAlertCount: 1,
      lockAlertCount: 1,
      unreachableCount: 0,
    },
    accounts,
    machines,
    pollIntervalSeconds: 30,
    metricsPollIntervalSeconds: 15,
    generatedAt: new Date().toISOString(),
    ...overrides,
  };
}

function renderFleet(initialEntry = '/') {
  return renderWithProviders(
    <>
      <Routes>
        <Route path="/" element={<FleetPage />} />
        <Route path="/commands" element={<div>Commands Destination</div>} />
        <Route path="/accounts/:accountId/vms/:machineId" element={<div>VM Detail Destination</div>} />
      </Routes>
      <LocationProbe />
    </>,
    { initialEntries: [initialEntry] },
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('FleetPage', () => {
  it('renders KPI StatCards, account chips, Run Command target link, Sync All, and passes axe check', async () => {
    const fleet = makeFleetResponse();
    const getFleetSpy = vi.spyOn(api, 'getFleet').mockResolvedValue(fleet);
    const syncSpy = vi.spyOn(api, 'syncAll').mockResolvedValueOnce({ ok: true });

    const { container } = renderFleet('/');

    expect(await screen.findByText('Running VMs')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Fleet Overview' })).toBeInTheDocument();

    // Verify all 4 KPI StatCards
    expect(screen.getByText('1 suspended · 2 stopped')).toBeInTheDocument();

    expect(screen.getByText('Active Accounts')).toBeInTheDocument();
    expect(screen.getByText('1 auto-disabled (401)')).toBeInTheDocument();

    expect(screen.getByText('Active Compute')).toBeInTheDocument();
    expect(screen.getByText('4 vCPU')).toBeInTheDocument();
    expect(screen.getByText('8 GiB RAM · 180 GiB Disk')).toBeInTheDocument();

    expect(screen.getByText('Active Alerts')).toBeInTheDocument();
    expect(screen.getByText('1 disk · 1 OOM · 1 lock')).toBeInTheDocument();

    // Account quick-filter chips & badges (401 Off, RO)
    const chipsGroup = screen.getByRole('group', { name: 'Filter by account' });
    expect(within(chipsGroup).getByRole('button', { name: /All Accounts/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(within(chipsGroup).getByText('RO')).toBeInTheDocument();
    expect(within(chipsGroup).getByText('401 Off')).toBeInTheDocument();

    // Run Command header button-link pre-selects only the 3 writable filtered VMs
    const runCmdLink = screen.getByRole('button', { name: /Run Command/i });
    const expectedTargets = encodeURIComponent('acc-1:vm-run,acc-1:vm-stop,acc-1:vm-susp');
    expect(runCmdLink).toHaveAttribute('href', `/commands?targets=${expectedTargets}`);

    // Wake All header button shows count of writable stopped + suspended VMs (2, skipping read-only vm-ro-stop)
    expect(screen.getByRole('button', { name: /Wake All \(2\)/i })).toBeEnabled();

    // Trigger Sync All and verify fleet invalidation
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /^Sync$/i }));

    await waitFor(() => {
      expect(syncSpy).toHaveBeenCalledTimes(1);
      expect(getFleetSpy).toHaveBeenCalledTimes(2);
    });

    expect(await axe(container)).toHaveNoViolations();
  });

  it('hides vm.orgName from Fleet table rows and mobile cards while keeping the Org filter dropdown', async () => {
    vi.spyOn(api, 'getFleet').mockResolvedValue(makeFleetResponse());

    renderFleet('/');

    const table = await screen.findByRole('table', { name: 'Fleet sandboxes' });

    // Confirm VMs and account names appear in the table, but orgName does NOT appear in any row
    expect(within(table).getByText('alpha-runner')).toBeInTheDocument();
    expect(within(table).getByText('beta-worker')).toBeInTheDocument();
    expect(within(table).queryByText('Secret Org Alpha')).not.toBeInTheDocument();
    expect(within(table).queryByText('Secret Org Beta')).not.toBeInTheDocument();

    // Also confirm orgName is NOT rendered anywhere in the page body before opening dropdown
    expect(screen.queryByText('Secret Org Alpha')).not.toBeInTheDocument();
    expect(screen.queryByText('Secret Org Beta')).not.toBeInTheDocument();

    // Confirm Org filter dropdown exists and exposes the org options when opened
    const orgTrigger = screen.getByRole('combobox', { name: 'Filter by organization' });
    expect(orgTrigger).toHaveTextContent('All Orgs');

    const user = userEvent.setup();
    await user.click(orgTrigger);

    expect(await screen.findByRole('option', { name: 'Secret Org Alpha' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Secret Org Beta' })).toBeInTheDocument();

    // Selecting an org updates ?org= and filters rows
    await user.click(screen.getByRole('option', { name: 'Secret Org Beta' }));

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('?org=org-beta');
      expect(within(table).queryByText('alpha-runner')).not.toBeInTheDocument();
      expect(within(table).getByText('beta-worker')).toBeInTheDocument();
      expect(within(table).getByText('delta-readonly')).toBeInTheDocument();
    });
  });

  it('persists URL filters (?account, ?org, ?state, ?q) on load and interaction', async () => {
    vi.spyOn(api, 'getFleet').mockResolvedValue(makeFleetResponse());

    // Hydrate from URL params directly
    renderFleet('/?account=acc-1&state=running&q=env%3Dprod');

    const table = await screen.findByRole('table', { name: 'Fleet sandboxes' });
    expect(within(table).getByText('alpha-runner')).toBeInTheDocument();
    expect(within(table).queryByText('beta-worker')).not.toBeInTheDocument();
    expect(within(table).queryByText('gamma-notebook')).not.toBeInTheDocument();
    expect(within(table).queryByText('delta-readonly')).not.toBeInTheDocument();

    // Desktop search box reflects ?q=
    const searchInput = screen.getByRole('textbox', {
      name: 'Search name, ID, template, labels…',
    });
    expect(searchInput).toHaveValue('env=prod');

    // Clear search and switch state filter via Select dropdown
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/?account=acc-1&state=running');
    });

    const stateTrigger = screen.getByRole('combobox', { name: 'Filter by state' });
    await user.click(stateTrigger);
    await user.click(await screen.findByRole('option', { name: 'Suspended' }));

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent(
        '/?account=acc-1&state=suspended',
      );
      expect(within(table).getByText('gamma-notebook')).toBeInTheDocument();
      expect(within(table).queryByText('alpha-runner')).not.toBeInTheDocument();
    });

    // Clicking active account chip toggles ?account off
    const chipsGroup = screen.getByRole('group', { name: 'Filter by account' });
    await user.click(within(chipsGroup).getByRole('button', { name: /Prod Account/i }));

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/?state=suspended');
    });
  });

  it('preserves full search string under rapid typing without dropping characters', async () => {
    vi.spyOn(api, 'getFleet').mockResolvedValue(makeFleetResponse());

    renderFleet('/');

    const table = await screen.findByRole('table', { name: 'Fleet sandboxes' });
    const searchInput = screen.getByRole('textbox', {
      name: 'Search name, ID, template, labels…',
    });
    const user = userEvent.setup({ delay: null });

    await user.type(searchInput, 'alpha-runner');

    expect(searchInput).toHaveValue('alpha-runner');
    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/?q=alpha-runner');
      expect(within(table).getByText('alpha-runner')).toBeInTheDocument();
      expect(within(table).queryByText('beta-worker')).not.toBeInTheDocument();
    });
  });

  it('supports row selection bulk actions for Run Command and Wake Selected', async () => {
    vi.spyOn(api, 'getFleet').mockResolvedValue(makeFleetResponse());
    const wakeResponse: WakeAllResponse = {
      total: 1,
      triggered: 1,
      skipped: 0,
      failed: 0,
      results: [
        {
          accountId: 'acc-1',
          accountName: 'Prod Account',
          machineId: 'vm-stop',
          machineName: 'beta-worker',
          action: 'start',
          operationId: 'op-wake-1',
          status: 'triggered',
        },
      ],
    };
    const wakeSpy = vi.spyOn(api, 'wakeAll').mockResolvedValueOnce(wakeResponse);

    renderFleet('/');

    const table = await screen.findByRole('table', { name: 'Fleet sandboxes' });
    const user = userEvent.setup();

    // Rows are sorted alphabetically: 1=alpha-runner (running, rw), 2=beta-worker (stopped, rw), 3=delta-readonly (stopped, ro), 4=gamma-notebook (suspended, rw)
    await user.click(within(table).getByRole('checkbox', { name: 'Select row 1' }));
    await user.click(within(table).getByRole('checkbox', { name: 'Select row 2' }));
    await user.click(within(table).getByRole('checkbox', { name: 'Select row 3' }));

    const bulkBar = await screen.findByRole('region', { name: 'Bulk actions' });
    expect(within(bulkBar).getByText('3 rows selected')).toBeInTheDocument();

    // 2 writable selected (alpha-runner + beta-worker; delta-readonly skipped)
    expect(within(bulkBar).getByRole('button', { name: 'Run Command (2)' })).toBeEnabled();
    // 1 wakeable writable selected (beta-worker; alpha-runner is running, delta-readonly is read-only)
    const wakeSelectedBtn = within(bulkBar).getByRole('button', { name: 'Wake Selected (1)' });
    expect(wakeSelectedBtn).toBeEnabled();

    // Open Wake Selected dialog and verify pre-flight scoped to selected rows
    await user.click(wakeSelectedBtn);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Wake All Sandboxes \(3 Selected VMs\)/i)).toBeInTheDocument();
    expect(within(dialog).getByText('Stopped VMs (will Start)')).toBeInTheDocument();
    expect(within(dialog).getByText('Skipped (read-only / disabled accounts)')).toBeInTheDocument();

    // Confirm wake selected -> calls api.wakeAll with selected machineIds
    await user.click(within(dialog).getByRole('button', { name: /Wake 1 VM$/i }));

    await waitFor(() => {
      expect(wakeSpy).toHaveBeenCalledWith({
        accountId: undefined,
        machineIds: ['vm-run', 'vm-stop', 'vm-ro-stop'],
      });
    });

    // Post-execution summary appears
    expect(await within(dialog).findByText('triggered (start)')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Done' }));

    // Selection cleared after wake selected succeeded; select row 1 & 2 to test bulk Run Command navigation
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'Bulk actions' })).not.toBeInTheDocument();
    });

    await user.click(within(table).getByRole('checkbox', { name: 'Select row 1' }));
    await user.click(within(table).getByRole('checkbox', { name: 'Select row 2' }));

    const bulkBar2 = await screen.findByRole('region', { name: 'Bulk actions' });
    await user.click(within(bulkBar2).getByRole('button', { name: 'Run Command (2)' }));

    await waitFor(() => {
      expect(screen.getByText('Commands Destination')).toBeInTheDocument();
      expect(screen.getByTestId('location-probe')).toHaveTextContent(
        `/commands?targets=${encodeURIComponent('acc-1:vm-run,acc-1:vm-stop')}`,
      );
    });
  });

  it('executes header Wake All flow with pre-flight breakdown and post-execution results', async () => {
    vi.spyOn(api, 'getFleet').mockResolvedValue(makeFleetResponse());
    const wakeResponse: WakeAllResponse = {
      total: 3,
      triggered: 1,
      skipped: 1,
      failed: 1,
      results: [
        {
          accountId: 'acc-1',
          accountName: 'Prod Account',
          machineId: 'vm-stop',
          machineName: 'beta-worker',
          action: 'start',
          status: 'triggered',
        },
        {
          accountId: 'acc-2',
          accountName: 'Readonly Audit',
          machineId: 'vm-ro-stop',
          machineName: 'delta-readonly',
          action: 'start',
          status: 'skipped',
          error: 'account is read-only or disabled',
        },
        {
          accountId: 'acc-1',
          accountName: 'Prod Account',
          machineId: 'vm-susp',
          machineName: 'gamma-notebook',
          action: 'resume',
          status: 'failed',
          error: 'upstream timeout',
        },
      ],
    };
    const wakeSpy = vi.spyOn(api, 'wakeAll').mockResolvedValueOnce(wakeResponse);

    const { container } = renderFleet('/');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /Wake All \(2\)/i }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Wake All Sandboxes \(All Filtered VMs\)/i)).toBeInTheDocument();
    expect(within(dialog).getByText('Stopped VMs (will Start)')).toBeInTheDocument();
    expect(within(dialog).getByText('Suspended VMs (will Resume)')).toBeInTheDocument();
    expect(within(dialog).getByText('Skipped (read-only / disabled accounts)')).toBeInTheDocument();

    expect(await axe(container)).toHaveNoViolations();

    await user.click(within(dialog).getByRole('button', { name: /Wake 2 VMs/i }));

    await waitFor(() => {
      expect(wakeSpy).toHaveBeenCalledWith({
        accountId: undefined,
        orgId: undefined,
        search: undefined,
        machineIds: ['vm-run', 'vm-stop', 'vm-ro-stop', 'vm-susp'],
      });
    });

    // Verify Triggered / Skipped / Failed cards & per-VM result badges
    expect(await within(dialog).findByText('Triggered')).toBeInTheDocument();
    expect(within(dialog).getByText('Skipped')).toBeInTheDocument();
    expect(within(dialog).getByText('Failed')).toBeInTheDocument();
    expect(within(dialog).getByText('triggered (start)')).toBeInTheDocument();
    expect(within(dialog).getByText('skipped (start)')).toBeInTheDocument();
    expect(within(dialog).getByText('failed (resume)')).toBeInTheDocument();
    expect(within(dialog).getByText('upstream timeout')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Done' }));
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: /Wake All Sandboxes/i }),
      ).not.toBeInTheDocument();
    });
  });

  it('navigates to VM detail when clicking a desktop table row and shows Key Err chip status', async () => {
    const fleet = makeFleetResponse({
      accounts: [
        makeAccount({ id: 'acc-1', name: 'Prod Account', lastSyncStatus: 'ok' }),
        makeAccount({
          id: 'acc-key',
          name: 'Key Err Account',
          lastSyncStatus: 'key_error',
          canWrite: false,
        }),
      ],
      summary: {
        ...makeFleetResponse().summary,
        autoDisabledAccounts: 0,
        keyErrorAccounts: 1,
      },
    });
    vi.spyOn(api, 'getFleet').mockResolvedValue(fleet);

    renderFleet('/');

    expect(await screen.findByText('1 key error')).toBeInTheDocument();
    expect(screen.getByText('Key Err')).toBeInTheDocument();

    const table = screen.getByRole('table', { name: 'Fleet sandboxes' });
    const user = userEvent.setup();
    await user.click(within(table).getByText('alpha-runner'));

    await waitFor(() => {
      expect(screen.getByText('VM Detail Destination')).toBeInTheDocument();
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/accounts/acc-1/vms/vm-run');
    });
  });

  it('truncates long sandbox IDs and copies the full ID without triggering row navigation', async () => {
    const longId = 'm_agq3x3m4l4p7nmexmtuivrebku';
    const fleet = makeFleetResponse({
      machines: [
        makeMachine({
          id: longId,
          name: 'efa',
          accountId: 'acc-1',
          accountName: 'Prod Account',
        }),
      ],
    });
    vi.spyOn(api, 'getFleet').mockResolvedValue(fleet);
    const writeTextSpy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);

    const { container } = renderFleet('/');
    const table = await screen.findByRole('table', { name: 'Fleet sandboxes' });

    const idSpan = within(table).getByTitle(longId);
    expect(idSpan).toHaveTextContent(longId);
    expect(idSpan.className).toContain('truncate');

    const user = userEvent.setup();
    const copyBtn = within(table).getByRole('button', { name: `Copy sandbox ID ${longId}` });
    await user.click(copyBtn);

    await waitFor(() => {
      expect(writeTextSpy).toHaveBeenCalledWith(longId);
    });
    expect(screen.getByTestId('location-probe')).toHaveTextContent('/');
    expect(screen.queryByText('VM Detail Destination')).not.toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('renders empty state when no accounts are connected and passes axe check', async () => {
    vi.spyOn(api, 'getFleet').mockResolvedValue(
      makeFleetResponse({
        accounts: [],
        machines: [],
        summary: {
          totalVMs: 0,
          runningVMs: 0,
          suspendedVMs: 0,
          stoppedVMs: 0,
          transitioningVMs: 0,
          errorVMs: 0,
          totalAccounts: 0,
          healthyAccounts: 0,
          degradedAccounts: 0,
          autoDisabledAccounts: 0,
          keyErrorAccounts: 0,
          runningVCPUs: 0,
          runningMemMiB: 0,
          totalVCPUs: 0,
          totalMemMiB: 0,
          totalDiskGiB: 0,
          alertCount: 0,
          oomAlertCount: 0,
          diskAlertCount: 0,
          lockAlertCount: 0,
          unreachableCount: 0,
        },
      }),
    );

    const { container } = renderFleet('/');

    expect(await screen.findByText('No InstaBox Accounts Connected')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add Account/i })).toHaveAttribute(
      'href',
      '/accounts?add=1',
    );
    expect(screen.getByRole('button', { name: /Wake All \(0\)/i })).toBeDisabled();
    expect(await axe(container)).toHaveNoViolations();
  });
});
