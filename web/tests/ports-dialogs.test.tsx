import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import {
  PublishPortDialog,
  RotateTokenDialog,
  TokenRevealDialog,
  UnpublishPortDialog,
} from '@/features/ports/dialogs';
import { PortsPage } from '@/features/ports/PortsPage';
import { api, ApiError } from '@/lib/api';
import type { FleetResponse, PublicPort } from '@/types/instabox';
import { renderWithProviders } from './test-utils';

const MOCK_FLEET: FleetResponse = {
  summary: {
    totalVMs: 3,
    runningVMs: 1,
    suspendedVMs: 1,
    stoppedVMs: 1,
    transitioningVMs: 0,
    errorVMs: 0,
    totalAccounts: 2,
    healthyAccounts: 2,
    degradedAccounts: 0,
    autoDisabledAccounts: 0,
    keyErrorAccounts: 0,
    runningVCPUs: 4,
    runningMemMiB: 4096,
    totalVCPUs: 12,
    totalMemMiB: 12288,
    totalDiskGiB: 60,
    alertCount: 0,
    oomAlertCount: 0,
    diskAlertCount: 0,
    lockAlertCount: 0,
    unreachableCount: 0,
  },
  accounts: [
    {
      id: 'acc-1',
      name: 'Primary Ops',
      baseUrl: 'https://api.instabox.dev',
      keyHint: 'ibk_••••1234',
      enabled: true,
      readOnly: false,
      writeCapable: true,
      canWrite: true,
      source: 'ui',
      userLogin: 'ops',
      userEmail: 'ops@example.com',
      orgs: [],
      lastSyncAt: new Date().toISOString(),
      lastSyncStatus: 'ok',
      lastError: '',
      consecutiveAuthFailures: 0,
      maxAuthFailures: 5,
      disabledReason: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'acc-ro',
      name: 'Audit Viewer',
      baseUrl: 'https://api.instabox.dev',
      keyHint: 'ibk_••••5678',
      enabled: true,
      readOnly: true,
      writeCapable: false,
      canWrite: false,
      source: 'seed',
      userLogin: 'audit',
      userEmail: 'audit@example.com',
      orgs: [],
      lastSyncAt: new Date().toISOString(),
      lastSyncStatus: 'ok',
      lastError: '',
      consecutiveAuthFailures: 0,
      maxAuthFailures: 5,
      disabledReason: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'acc-401',
      name: 'Revoked Key',
      baseUrl: 'https://api.instabox.dev',
      keyHint: 'ibk_••••0000',
      enabled: false,
      readOnly: false,
      writeCapable: true,
      canWrite: false,
      source: 'ui',
      userLogin: 'revoked',
      userEmail: 'revoked@example.com',
      orgs: [],
      lastSyncAt: new Date().toISOString(),
      lastSyncStatus: 'auto_disabled',
      lastError: '401 Unauthorized',
      consecutiveAuthFailures: 3,
      maxAuthFailures: 3,
      disabledReason: '401 Unauthorized',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  ],
  machines: [
    {
      id: 'vm-1',
      name: 'alpha-box',
      orgId: 'org-1',
      state: 'running',
      free: false,
      createdAt: new Date().toISOString(),
      suspendable: true,
      oomKills: 0,
      spec: { vcpus: 4, memMiB: 4096 },
      accountId: 'acc-1',
      accountName: 'Primary Ops',
      accountSource: 'ui',
      accountStatus: 'ok',
      orgName: 'Core',
      canWrite: true,
      readOnly: false,
      portsCount: 2,
      snapshotStale: false,
    },
    {
      id: 'vm-2',
      name: 'beta-box',
      orgId: 'org-1',
      state: 'suspended',
      free: false,
      createdAt: new Date().toISOString(),
      suspendable: true,
      oomKills: 0,
      spec: { vcpus: 4, memMiB: 4096 },
      accountId: 'acc-1',
      accountName: 'Primary Ops',
      accountSource: 'ui',
      accountStatus: 'ok',
      orgName: 'Core',
      canWrite: true,
      readOnly: false,
      portsCount: 1,
      snapshotStale: false,
    },
    {
      id: 'vm-empty',
      name: 'idle-box',
      orgId: 'org-1',
      state: 'stopped',
      free: false,
      createdAt: new Date().toISOString(),
      suspendable: true,
      oomKills: 0,
      spec: { vcpus: 4, memMiB: 4096 },
      accountId: 'acc-1',
      accountName: 'Primary Ops',
      accountSource: 'ui',
      accountStatus: 'ok',
      orgName: 'Core',
      canWrite: true,
      readOnly: false,
      portsCount: 0,
      snapshotStale: false,
    },
  ],
  pollIntervalSeconds: 15,
  metricsPollIntervalSeconds: 30,
  generatedAt: new Date().toISOString(),
};

const MOCK_PORTS: PublicPort[] = [
  {
    id: 'p-3000',
    machineId: 'vm-1',
    name: 'web-app',
    port: 3000,
    protocol: 'http',
    access: 'public',
    url: 'https://3000-alpha.instabox.dev',
    createdAt: new Date(Date.now() - 120_000).toISOString(),
    accountId: 'acc-1',
    accountName: 'Primary Ops',
    orgName: 'Core',
    machineName: 'alpha-box',
    machineState: 'running',
    canWrite: true,
  },
  {
    id: 'p-5432',
    machineId: 'vm-1',
    name: 'postgres',
    port: 5432,
    protocol: 'tcp',
    access: 'public',
    address: 'pg-alpha.instabox.dev:5432',
    url: 'tls://pg-alpha.instabox.dev:5432',
    createdAt: new Date(Date.now() - 3600_000).toISOString(),
    accountId: 'acc-1',
    accountName: 'Primary Ops',
    orgName: 'Core',
    machineName: 'alpha-box',
    machineState: 'running',
    canWrite: true,
  },
  {
    id: 'p-8080',
    machineId: 'vm-2',
    name: 'admin-api',
    port: 8080,
    protocol: 'http',
    access: 'private',
    url: 'https://8080-beta.instabox.dev',
    createdAt: new Date(Date.now() - 7200_000).toISOString(),
    accountId: 'acc-1',
    accountName: 'Primary Ops',
    orgName: 'Core',
    machineName: 'beta-box',
    machineState: 'suspended',
    canWrite: true,
  },
];

afterEach(() => {
  vi.restoreAllMocks();
});

describe('PublishPortDialog', () => {
  it('validates reserved ports 5901 and 6768 and disables submit', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <PublishPortDialog
        isOpen={true}
        onClose={vi.fn()}
        fleet={MOCK_FLEET}
        fixedTarget={{
          accountId: 'acc-1',
          accountName: 'Primary Ops',
          machineId: 'vm-1',
          machineName: 'alpha-box',
          machineState: 'running',
          portsCount: 2,
          canWrite: true,
        }}
        onPublished={vi.fn()}
      />,
    );

    const dialog = await screen.findByRole('dialog');
    // Verify Kumi LayerDialog structure: header inside surface, actions outside surface on popover shell
    const surface = dialog.querySelector('[data-slot="layer-dialog-surface"]');
    const header = dialog.querySelector('[data-slot="layer-dialog-header"]');
    const actions = dialog.querySelector('[data-slot="layer-dialog-actions"]');
    expect(surface).not.toBeNull();
    expect(header).not.toBeNull();
    expect(actions).not.toBeNull();
    expect(header?.textContent).toContain('Publish Sandbox Port');
    expect(surface?.contains(actions)).toBe(false);

    const portInput = within(dialog).getByRole('spinbutton');
    const submitBtn = within(dialog).getByRole('button', { name: /^publish port$/i });

    await user.clear(portInput);
    await user.type(portInput, '5901');
    expect(within(dialog).getByText(/port 5901 is reserved for instabox desktop \(vnc\)/i)).toBeInTheDocument();
    expect(submitBtn).toBeDisabled();

    await user.clear(portInput);
    await user.type(portInput, '6768');
    expect(within(dialog).getByText(/port 6768 is reserved for orca agent daemon/i)).toBeInTheDocument();
    expect(submitBtn).toBeDisabled();

    // Clicking preset restores valid port
    await user.click(within(dialog).getByRole('button', { name: '5173' }));
    expect(portInput).toHaveValue(5173);
    expect(submitBtn).toBeEnabled();

    expect(await axe(dialog)).toHaveNoViolations();
  });

  it('locks Access Mode to Public when TCP protocol is selected', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <PublishPortDialog
        isOpen={true}
        onClose={vi.fn()}
        fleet={MOCK_FLEET}
        fixedTarget={{
          accountId: 'acc-1',
          accountName: 'Primary Ops',
          machineId: 'vm-1',
          machineName: 'alpha-box',
          machineState: 'running',
          portsCount: 1,
          canWrite: true,
        }}
        onPublished={vi.fn()}
      />,
    );

    const dialog = await screen.findByRole('dialog');
    const privateBtn = within(dialog).getByRole('button', { name: /private/i });
    const publicBtn = within(dialog).getByRole('button', { name: /public/i });
    const tcpBtn = within(dialog).getByRole('button', { name: /^tcp$/i });

    await user.click(privateBtn);
    expect(privateBtn).toHaveAttribute('aria-pressed', 'true');

    await user.click(tcpBtn);
    expect(publicBtn).toHaveAttribute('aria-pressed', 'true');
    expect(privateBtn).toBeDisabled();
    expect(within(dialog).getByText(/locked to public for tcp tls sni endpoints/i)).toBeInTheDocument();
  });

  it('shows duplicate port alert with Switch to Edit and protocol conflict 409 alert', async () => {
    const user = userEvent.setup();
    const onSwitchToEdit = vi.fn();
    renderWithProviders(
      <PublishPortDialog
        isOpen={true}
        onClose={vi.fn()}
        fleet={MOCK_FLEET}
        fixedTarget={{
          accountId: 'acc-1',
          accountName: 'Primary Ops',
          machineId: 'vm-1',
          machineName: 'alpha-box',
          machineState: 'running',
          portsCount: 2,
          canWrite: true,
        }}
        existingPorts={MOCK_PORTS}
        onSwitchToEdit={onSwitchToEdit}
        onPublished={vi.fn()}
      />,
    );

    const dialog = await screen.findByRole('dialog');
    // Default port is 3000 which already exists as HTTP on vm-1
    expect(within(dialog).getByText(/port already published/i)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /switch to edit/i }));
    expect(onSwitchToEdit).toHaveBeenCalledWith(MOCK_PORTS[0]);

    // Switching protocol to TCP on port 3000 triggers 409 conflict & blocks submit
    await user.click(within(dialog).getByRole('button', { name: /^tcp$/i }));
    expect(within(dialog).getByText(/prevents 409 conflict/i)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /^publish port$/i })).toBeDisabled();
  });

  it('shows 16/16 quota reached alert and blocks submission', async () => {
    renderWithProviders(
      <PublishPortDialog
        isOpen={true}
        onClose={vi.fn()}
        fleet={MOCK_FLEET}
        fixedTarget={{
          accountId: 'acc-1',
          accountName: 'Primary Ops',
          machineId: 'vm-1',
          machineName: 'alpha-box',
          machineState: 'stopped',
          portsCount: 16,
          canWrite: true,
        }}
        onPublished={vi.fn()}
      />,
    );

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/maximum quota of 16 exposed ports reached/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/will return http/i)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /^publish port$/i })).toBeDisabled();
  });

  it('publishes a private port and transitions cleanly to TokenRevealContent', async () => {
    const user = userEvent.setup();
    const publishedPort: PublicPort = {
      id: 'p-9000',
      machineId: 'vm-1',
      name: 'metrics',
      port: 9000,
      protocol: 'http',
      access: 'private',
      url: 'https://9000-alpha.instabox.dev',
      token: 'ibp_secret_one_time_token_9000',
      tokenUrl: 'https://9000-alpha.instabox.dev?_token=ibp_secret_one_time_token_9000',
    };
    const publishSpy = vi.spyOn(api, 'publishPort').mockResolvedValueOnce(publishedPort);
    const onPublished = vi.fn();
    const onClose = vi.fn();

    renderWithProviders(
      <PublishPortDialog
        isOpen={true}
        onClose={onClose}
        fleet={MOCK_FLEET}
        fixedTarget={{
          accountId: 'acc-1',
          accountName: 'Primary Ops',
          machineId: 'vm-1',
          machineName: 'alpha-box',
          machineState: 'running',
          portsCount: 2,
          canWrite: true,
        }}
        onPublished={onPublished}
      />,
    );

    const dialog = await screen.findByRole('dialog');
    const portInput = within(dialog).getByRole('spinbutton');
    await user.clear(portInput);
    await user.type(portInput, '9000');

    const nameInput = within(dialog).getByPlaceholderText(/e\.g\. web, api, vite/i);
    await user.type(nameInput, 'metrics');
    await user.click(within(dialog).getByRole('button', { name: /private/i }));
    await user.click(within(dialog).getByRole('button', { name: /^publish port$/i }));

    await waitFor(() => {
      expect(publishSpy).toHaveBeenCalledWith('acc-1', 'vm-1', {
        port: 9000,
        name: 'metrics',
        protocol: 'http',
        access: 'private',
        machineName: 'alpha-box',
      });
      expect(onPublished).toHaveBeenCalledWith(publishedPort);
    });

    expect(await screen.findByText(/one-time private port credentials/i)).toBeInTheDocument();
    const revealedHeader = dialog.querySelector('[data-slot="layer-dialog-header"]');
    const revealedSurface = dialog.querySelector('[data-slot="layer-dialog-surface"]');
    const revealedActions = dialog.querySelector('[data-slot="layer-dialog-actions"]');
    expect(revealedHeader?.textContent).toContain('One-Time Private Port Credentials');
    expect(revealedSurface?.contains(revealedActions)).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
    expect(await axe(dialog)).toHaveNoViolations();
  });

  it('shows read-only account alert and access-mode change warning in edit mode', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <PublishPortDialog
        isOpen={true}
        onClose={vi.fn()}
        fleet={MOCK_FLEET}
        editingPort={{ ...MOCK_PORTS[0], canWrite: false }}
        fixedTarget={{
          accountId: 'acc-ro',
          accountName: 'Audit Viewer',
          machineId: 'vm-1',
          machineName: 'alpha-box',
          machineState: 'running',
          canWrite: false,
        }}
        onPublished={vi.fn()}
      />,
    );

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/read-only account/i)).toBeInTheDocument();
    expect(within(dialog).getByRole('spinbutton')).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: /^tcp$/i })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: /save changes/i })).toBeDisabled();

    // Toggling public -> private shows access-mode change alert
    await user.click(within(dialog).getByRole('button', { name: /private/i }));
    expect(within(dialog).getByText(/access mode change/i)).toBeInTheDocument();
    expect(await axe(dialog)).toHaveNoViolations();
  });
});

describe('TokenRevealDialog', () => {
  it('masks secrets by default, toggles reveal, copies unmasked token, and passes axe', async () => {
    const user = userEvent.setup();
    const writeTextSpy = vi.spyOn(navigator.clipboard, 'writeText');
    const onClose = vi.fn();
    const secretPort: PublicPort = {
      id: 'p-8080',
      machineId: 'vm-2',
      name: 'admin-api',
      port: 8080,
      protocol: 'http',
      access: 'private',
      url: 'https://8080-beta.instabox.dev',
      token: 'ibp_live_secret_token_abc123',
      tokenUrl: 'https://8080-beta.instabox.dev?_token=ibp_live_secret_token_abc123',
    };

    renderWithProviders(
      <TokenRevealDialog port={secretPort} machineName="beta-box" onClose={onClose} />,
    );

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/zero-leak policy/i)).toBeInTheDocument();

    // Masked initially — raw token is not visibly printed in DOM
    expect(within(dialog).queryByText('ibp_live_secret_token_abc123')).not.toBeInTheDocument();

    // External link opens authenticated URL
    const openLink = within(dialog).getByRole('link', { name: /open authenticated url/i });
    expect(openLink).toHaveAttribute('href', secretPort.tokenUrl);
    expect(openLink).toHaveAttribute('target', '_blank');

    // Copy bearer token while masked still copies the real secret
    await user.click(within(dialog).getByRole('button', { name: /copy bearer token/i }));
    await waitFor(() => {
      expect(writeTextSpy).toHaveBeenCalledWith('ibp_live_secret_token_abc123');
    });

    // Reveal the Bearer Token block (2nd Reveal button: Auth URL, Bearer Token, cURL)
    const revealButtons = within(dialog).getAllByRole('button', { name: /reveal value/i });
    expect(revealButtons).toHaveLength(3);
    await user.click(revealButtons[1]);
    expect(within(dialog).getByText('ibp_live_secret_token_abc123')).toBeInTheDocument();

    expect(await axe(dialog)).toHaveNoViolations();

    await user.click(within(dialog).getByRole('button', { name: /i've saved the credentials/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('RotateTokenDialog', () => {
  it('rotates private port token via api.publishPort with rotateToken=true and passes axe', async () => {
    const user = userEvent.setup();
    const rotatedPort: PublicPort = {
      ...MOCK_PORTS[2],
      token: 'ibp_rotated_token_xyz',
      tokenUrl: 'https://8080-beta.instabox.dev?_token=ibp_rotated_token_xyz',
    };
    const publishSpy = vi.spyOn(api, 'publishPort').mockResolvedValueOnce(rotatedPort);
    const onRotated = vi.fn();

    renderWithProviders(
      <RotateTokenDialog
        target={{
          accountId: 'acc-1',
          machineId: 'vm-2',
          machineName: 'beta-box',
          port: MOCK_PORTS[2],
        }}
        onClose={vi.fn()}
        onRotated={onRotated}
      />,
    );

    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/rotate private port token/i)).toBeInTheDocument();
    expect(await axe(dialog)).toHaveNoViolations();

    await user.click(within(dialog).getByRole('button', { name: /^rotate token$/i }));
    await waitFor(() => {
      expect(publishSpy).toHaveBeenCalledWith('acc-1', 'vm-2', {
        port: 8080,
        name: 'admin-api',
        protocol: 'http',
        access: 'private',
        rotateToken: true,
        machineName: 'beta-box',
      });
      expect(onRotated).toHaveBeenCalledWith(rotatedPort);
    });
  });

  it('displays API error alert when rotation fails', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'publishPort').mockRejectedValueOnce(new ApiError(500, 'err', 'Rotation rejected'));

    renderWithProviders(
      <RotateTokenDialog
        target={{
          accountId: 'acc-1',
          machineId: 'vm-2',
          machineName: 'beta-box',
          port: MOCK_PORTS[2],
        }}
        onClose={vi.fn()}
        onRotated={vi.fn()}
      />,
    );

    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: /^rotate token$/i }));
    expect(await within(dialog).findByText(/rotation rejected/i)).toBeInTheDocument();
  });
});

describe('UnpublishPortDialog', () => {
  it('calls api.unpublishPort on destructive confirmation and passes axe', async () => {
    const user = userEvent.setup();
    const unpublishSpy = vi.spyOn(api, 'unpublishPort').mockResolvedValueOnce(undefined);
    const onUnpublished = vi.fn();

    renderWithProviders(
      <UnpublishPortDialog
        target={{
          accountId: 'acc-1',
          machineId: 'vm-1',
          machineName: 'alpha-box',
          port: MOCK_PORTS[0],
        }}
        onClose={vi.fn()}
        onUnpublished={onUnpublished}
      />,
    );

    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/unpublish port :3000/i)).toBeInTheDocument();
    expect(await axe(dialog)).toHaveNoViolations();

    await user.click(within(dialog).getByRole('button', { name: /^unpublish port$/i }));
    await waitFor(() => {
      expect(unpublishSpy).toHaveBeenCalledWith('acc-1', 'vm-1', 3000, 'alpha-box');
      expect(onUnpublished).toHaveBeenCalledTimes(1);
    });
  });
});

describe('PortsPage', () => {
  it('renders KPI stats, List view DataTable, quick-wake, and switches to Grouped by VM with empty VM toggle', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'getPorts').mockResolvedValue({ ports: MOCK_PORTS });
    vi.spyOn(api, 'getFleet').mockResolvedValue(MOCK_FLEET);
    const vmActionSpy = vi.spyOn(api, 'vmAction').mockResolvedValue({
      id: 'op-wake-1',
      machineId: 'vm-2',
      type: 'resume',
      state: 'queued',
      createdAt: new Date().toISOString(),
    });

    const { container } = renderWithProviders(<PortsPage />, {
      initialEntries: ['/ports'],
    });

    // Wait for data table to populate
    const table = await screen.findByRole('table', { name: /exposed ports/i });
    expect(within(table).getByText(':3000')).toBeInTheDocument();
    expect(within(table).getByText(':5432')).toBeInTheDocument();
    expect(within(table).getByText(':8080')).toBeInTheDocument();

    // Verify account chips distinguish 401 auto-disabled from RO
    const accountGroup = screen.getByRole('group', { name: 'Filter by account' });
    const revokedChip = within(accountGroup).getByRole('button', { name: /Revoked Key/i });
    expect(within(revokedChip).getByText('401 Off')).toBeInTheDocument();
    expect(within(revokedChip).queryByText('RO')).not.toBeInTheDocument();
    const roChip = within(accountGroup).getByRole('button', { name: /Audit Viewer/i });
    expect(within(roChip).getByText('RO')).toBeInTheDocument();

    // Verify List view uses compact icon-only square row action buttons
    const editButtons = within(table).getAllByRole('button', { name: /^edit$/i });
    expect(editButtons[0]).toHaveAttribute('data-shape', 'square');

    // Verify 4 KPI StatCards
    expect(screen.getByText('Total Published')).toBeInTheDocument();
    expect(screen.getByText('2 HTTP · 1 TCP')).toBeInTheDocument();
    expect(screen.getByText('Public Ingress')).toBeInTheDocument();
    expect(screen.getByText('Private (Token)')).toBeInTheDocument();
    expect(screen.getByText('Live Reachable')).toBeInTheDocument();
    expect(screen.getByText('1 on offline VM (503)')).toBeInTheDocument();

    // Quick-wake suspended VM from List view
    const wakeBtn = within(table).getByRole('button', { name: /wake vm/i });
    await user.click(wakeBtn);
    await waitFor(() => {
      expect(vmActionSpy).toHaveBeenCalledWith('acc-1', 'vm-2', 'resume', { machineName: 'beta-box' });
    });

    // Accessibility audit in List view
    expect(await axe(container)).toHaveNoViolations();

    // Switch to Grouped by VM view
    await user.click(screen.getByRole('button', { name: /grouped by vm/i }));
    expect(screen.queryByRole('table', { name: /exposed ports/i })).not.toBeInTheDocument();
    expect(screen.getByText('2 / 16 ports')).toBeInTheDocument();
    expect(screen.getByText('1 / 16 ports')).toBeInTheDocument();
    expect(screen.queryByText('idle-box')).not.toBeInTheDocument();

    // Toggle "Show VMs with 0 ports" Kumi Switch
    const emptySwitch = screen.getByRole('switch', { name: /show vms with 0 ports/i });
    await user.click(emptySwitch);
    expect(await screen.findByText('idle-box')).toBeInTheDocument();
    expect(screen.getByText('0 / 16 ports')).toBeInTheDocument();
    expect(screen.getByText(/no ports published yet on this sandbox/i)).toBeInTheDocument();

    // Accessibility audit in Grouped view
    expect(await axe(container)).toHaveNoViolations();
  });

  it('filters ports by search query and clears filters cleanly', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'getPorts').mockResolvedValue({ ports: MOCK_PORTS });
    vi.spyOn(api, 'getFleet').mockResolvedValue(MOCK_FLEET);

    renderWithProviders(<PortsPage />, { initialEntries: ['/ports'] });
    const table = await screen.findByRole('table', { name: /exposed ports/i });

    const searchInput = screen.getByRole('textbox', { name: /search exposed ports/i });
    await user.type(searchInput, 'postgres');

    await waitFor(() => {
      expect(within(table).getByText(':5432')).toBeInTheDocument();
      expect(within(table).queryByText(':3000')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /^clear$/i }));
    await waitFor(() => {
      expect(within(table).getByText(':3000')).toBeInTheDocument();
      expect(within(table).getByText(':5432')).toBeInTheDocument();
    });
  });

  it('hydrates URL search params (?view=grouped&empty=1&access=private) and supports Rotate -> TokenReveal flow', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'getPorts').mockResolvedValue({ ports: MOCK_PORTS });
    vi.spyOn(api, 'getFleet').mockResolvedValue(MOCK_FLEET);
    vi.spyOn(api, 'publishPort').mockResolvedValueOnce({
      ...MOCK_PORTS[2],
      token: 'ibp_reissued_token_456',
      tokenUrl: 'https://8080-beta.instabox.dev?_token=ibp_reissued_token_456',
    });

    renderWithProviders(<PortsPage />, {
      initialEntries: ['/ports?view=grouped&empty=1&access=private'],
    });

    expect(await screen.findByText(':8080')).toBeInTheDocument();
    expect(screen.queryByText(':3000')).not.toBeInTheDocument();
    expect(screen.getByText('idle-box')).toBeInTheDocument();

    // Trigger Rotate dialog from the private port row -> transitions to TokenRevealDialog
    await user.click(screen.getByRole('button', { name: /^rotate$/i }));
    const alertDialog = await screen.findByRole('alertdialog');
    await user.click(within(alertDialog).getByRole('button', { name: /^rotate token$/i }));

    const revealDialog = await screen.findByRole('dialog', {
      name: /one-time private port credentials/i,
    });
    expect(within(revealDialog).getByText(/zero-leak policy/i)).toBeInTheDocument();
    expect(screen.getByText(/rotated private token for port :8080/i)).toBeInTheDocument();
  });
});
