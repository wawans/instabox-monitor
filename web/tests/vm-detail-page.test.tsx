import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { Route, Routes } from 'react-router-dom';
import type {
  PublishPortDialogProps,
  RotateTokenDialogProps,
  TokenRevealDialogProps,
  UnpublishPortDialogProps,
} from '@/features/ports/types';
import { VMDetailPage } from '@/features/vm-detail/VMDetailPage';
import { useActiveOps } from '@/hooks/useActiveOps';
import { api } from '@/lib/api';
import type {
  Account,
  Machine,
  MachineDisk,
  MachineLogsResponse,
  MachineMetricsResponse,
  Operation,
  ProcessListResponse,
  PublicPort,
  PublicPortListResponse,
} from '@/types/instabox';
import { renderWithProviders } from './test-utils';

vi.mock('@/features/ports/dialogs', () => ({
  PublishPortDialog: ({ isOpen, onClose, editingPort, onPublished }: PublishPortDialogProps) =>
    isOpen ? (
      <div data-testid="publish-port-dialog">
        <span>{editingPort ? `Edit port ${editingPort.port}` : 'Publish new port'}</span>
        <button
          type="button"
          onClick={() =>
            onPublished({
              id: 'port-new',
              machineId: 'vm-1',
              port: editingPort?.port ?? 9000,
              protocol: 'http',
              access: 'public',
              url: 'https://9000-vm-1.instabox.test',
            })
          }
        >
          Confirm Publish
        </button>
        <button type="button" onClick={onClose}>
          Close Publish
        </button>
      </div>
    ) : null,
  RotateTokenDialog: ({ target, onClose, onRotated }: RotateTokenDialogProps) =>
    target ? (
      <div data-testid="rotate-token-dialog">
        <span>Rotate port {target.port.port}</span>
        <button
          type="button"
          onClick={() =>
            onRotated({
              ...target.port,
              token: 'rotated-secret-token',
              tokenUrl: `${target.port.url}?_token=rotated-secret-token`,
            })
          }
        >
          Confirm Rotate
        </button>
        <button type="button" onClick={onClose}>
          Close Rotate
        </button>
      </div>
    ) : null,
  UnpublishPortDialog: ({ target, onClose, onUnpublished }: UnpublishPortDialogProps) =>
    target ? (
      <div data-testid="unpublish-port-dialog">
        <span>Unpublish port {target.port.port}</span>
        <button type="button" onClick={onUnpublished}>
          Confirm Unpublish
        </button>
        <button type="button" onClick={onClose}>
          Close Unpublish
        </button>
      </div>
    ) : null,
  TokenRevealDialog: ({ port, onClose }: TokenRevealDialogProps) =>
    port ? (
      <div data-testid="token-reveal-dialog">
        <span>Revealed token for :{port.port}</span>
        <button type="button" onClick={onClose}>
          Close Reveal
        </button>
      </div>
    ) : null,
}));

const nowIso = new Date().toISOString();

const mockAccount: Account = {
  id: 'acc-1',
  name: 'prod-account',
  baseUrl: 'https://api.instabox.test',
  keyHint: 'ib_...1234',
  enabled: true,
  readOnly: false,
  writeCapable: true,
  canWrite: true,
  source: 'ui',
  userLogin: 'ops',
  userEmail: 'ops@example.com',
  orgs: [],
  lastSyncAt: nowIso,
  lastSyncStatus: 'ok',
  lastError: '',
  consecutiveAuthFailures: 0,
  maxAuthFailures: 5,
  disabledReason: '',
  createdAt: nowIso,
  updatedAt: nowIso,
};

const mockMachine: Machine = {
  id: 'vm-1',
  name: 'alpha-sandbox',
  orgId: 'org-1',
  state: 'running',
  free: false,
  autoSuspendAfterSeconds: 1800,
  createdAt: nowIso,
  runStartedAt: new Date(Date.now() - 3700_000).toISOString(),
  suspendable: true,
  oomKills: 2,
  lastOom: {
    at: nowIso,
    pid: 4321,
    process: 'python3',
    rssBytes: 2 * 1024 * 1024 * 1024,
  },
  lastError: {
    code: 'disk_pressure',
    message: 'Root partition crossed 95% threshold',
  },
  abuseLock: {
    kind: 'cpu_quota',
    explanation: 'Sustained crypto mining signature detected',
  },
  spec: {
    vcpus: 4,
    memMiB: 8192,
    gpus: 1,
    gpuType: 'L4',
  },
  storage: {
    mountPath: '/data',
    persistent: true,
    sizeGiB: 50,
    synced: true,
  },
  runtime: {
    hostUnreachable: false,
    processesPreserved: true,
    ready: true,
  },
  template: {
    id: 'ubuntu-24.04',
    version: 'v3',
    kernel: '6.8.0-instabox',
  },
  metadata: {
    env: 'prod',
    team: 'infra',
  },
};

const mockPorts: PublicPort[] = [
  {
    id: 'p-1',
    machineId: 'vm-1',
    name: 'web-ui',
    port: 3000,
    protocol: 'http',
    access: 'public',
    url: 'https://3000-vm-1.instabox.test',
    createdAt: nowIso,
  },
  {
    id: 'p-2',
    machineId: 'vm-1',
    name: 'admin-api',
    port: 8080,
    protocol: 'http',
    access: 'private',
    url: 'https://8080-vm-1.instabox.test',
    createdAt: nowIso,
  },
];

const mockMetrics: MachineMetricsResponse = {
  metrics: [
    {
      timestamp: new Date(Date.now() - 60_000).toISOString(),
      cpuCount: 4,
      cpuUsedPct: 32.4,
      memUsed: 3 * 1024 * 1024 * 1024,
      memTotal: 8 * 1024 * 1024 * 1024,
      diskUsed: 15 * 1024 * 1024 * 1024,
      diskTotal: 50 * 1024 * 1024 * 1024,
      diskReadBytesPerSec: 120 * 1024,
      diskWriteBytesPerSec: 64 * 1024,
      netInBytesPerSec: 512 * 1024,
      netOutBytesPerSec: 256 * 1024,
      gpuCount: 1,
      gpuUsedPct: 48.5,
      gpuMemUsed: 4 * 1024 * 1024 * 1024,
      gpuMemTotal: 16 * 1024 * 1024 * 1024,
    },
    {
      timestamp: nowIso,
      cpuCount: 4,
      cpuUsedPct: 45.2,
      memUsed: 4 * 1024 * 1024 * 1024,
      memTotal: 8 * 1024 * 1024 * 1024,
      diskUsed: 16 * 1024 * 1024 * 1024,
      diskTotal: 50 * 1024 * 1024 * 1024,
      diskReadBytesPerSec: 200 * 1024,
      diskWriteBytesPerSec: 95 * 1024,
      netInBytesPerSec: 640 * 1024,
      netOutBytesPerSec: 320 * 1024,
      gpuCount: 1,
      gpuUsedPct: 62.0,
      gpuMemUsed: 6 * 1024 * 1024 * 1024,
      gpuMemTotal: 16 * 1024 * 1024 * 1024,
    },
  ],
};

const mockDisk: MachineDisk = {
  measuredAt: nowIso,
  warning: {
    level: 'critical',
    mount: '/data',
    message: 'Persistent volume is nearly full',
    noSpace: false,
    usedPct: 92.4,
  },
  filesystems: [
    {
      mount: '/',
      sizeBytes: 20 * 1024 * 1024 * 1024,
      usedBytes: 8 * 1024 * 1024 * 1024,
      availableBytes: 12 * 1024 * 1024 * 1024,
      usedPct: 40.0,
      inodesUsedPct: 12.5,
      level: 'ok',
    },
    {
      mount: '/data',
      sizeBytes: 50 * 1024 * 1024 * 1024,
      usedBytes: 46.2 * 1024 * 1024 * 1024,
      availableBytes: 3.8 * 1024 * 1024 * 1024,
      usedPct: 92.4,
      inodesUsedPct: 68.1,
      level: 'critical',
    },
  ],
};

const mockProcesses: ProcessListResponse = {
  machineId: 'vm-1',
  state: 'running',
  live: true,
  capturedAt: nowIso,
  truncated: false,
  processes: [
    {
      pid: 205,
      ppid: 1,
      user: 'app',
      cpuPercent: 14.5,
      memPercent: 12.0,
      elapsedSeconds: 3600,
      command: 'node server.js',
    },
    {
      pid: 101,
      ppid: 0,
      user: 'root',
      cpuPercent: 2.1,
      memPercent: 1.4,
      elapsedSeconds: 7200,
      command: '/sbin/init',
    },
    {
      pid: 412,
      ppid: 205,
      user: 'ml',
      cpuPercent: 85.0,
      memPercent: 48.2,
      elapsedSeconds: 420,
      command: 'python3 train.py --epochs=50',
    },
  ],
};

const mockLogs: MachineLogsResponse = {
  machineId: 'vm-1',
  state: 'running',
  console: '[    0.000000] Linux version 6.8.0-instabox\n[    1.234567] Ready for connections\n',
  consoleReset: false,
  consoleTruncated: false,
  cursor: 2,
  operations: [
    {
      id: 'op-1',
      machineId: 'vm-1',
      type: 'start',
      state: 'succeeded',
      trigger: 'user',
      createdAt: new Date(Date.now() - 120_000).toISOString(),
    },
    {
      id: 'op-2',
      machineId: 'vm-1',
      type: 'suspend',
      state: 'failed',
      trigger: 'auto-suspend',
      error: {
        code: 'busy_device',
        message: 'Active GPU context blocked suspend',
      },
      createdAt: nowIso,
    },
  ],
};

const mockPortsResponse: PublicPortListResponse = {
  enabled: true,
  ports: mockPorts,
};

function renderPage(vmOverride?: Partial<Machine>, portsOverride?: Partial<PublicPortListResponse>) {
  vi.spyOn(api, 'getVM').mockResolvedValue({
    account: mockAccount,
    machine: { ...mockMachine, ...vmOverride },
    ports: portsOverride?.ports ?? mockPorts,
  });
  vi.spyOn(api, 'getVMMetrics').mockResolvedValue(mockMetrics);
  vi.spyOn(api, 'getVMDisk').mockResolvedValue(mockDisk);
  vi.spyOn(api, 'getVMProcesses').mockResolvedValue(mockProcesses);
  vi.spyOn(api, 'getVMLogs').mockResolvedValue(mockLogs);
  vi.spyOn(api, 'listMachinePorts').mockResolvedValue({
    ...mockPortsResponse,
    ...portsOverride,
  });

  return renderWithProviders(
    <Routes>
      <Route path="/accounts/:accountId/vms/:machineId" element={<VMDetailPage />} />
    </Routes>,
    { initialEntries: ['/accounts/acc-1/vms/vm-1'] },
  );
}

describe('VMDetailPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders VM header, breadcrumbs, metrics charts (including GPU), time range selector, and passes axe', async () => {
    const { container } = renderPage();
    const user = userEvent.setup();

    expect(await screen.findByRole('heading', { name: 'alpha-sandbox' })).toBeInTheDocument();

    // Breadcrumbs: Fleet link + account name + current VM page
    const nav = screen.getByRole('navigation', { name: 'Breadcrumb' });
    const fleetLink = within(nav).getByRole('link', { name: 'Fleet' });
    expect(fleetLink).toHaveAttribute('href', '/');
    expect(within(nav).getByText('prod-account')).toBeInTheDocument();

    // Summary metadata & Run Command link
    expect(screen.getByText('vm-1')).toBeInTheDocument();
    expect(screen.getByText('4 vCPU')).toBeInTheDocument();
    expect(screen.getByText('8 GiB RAM')).toBeInTheDocument();
    expect(screen.getByText('50 GiB /data')).toBeInTheDocument();
    expect(screen.getByText('2 OOM')).toBeInTheDocument();

    const runCmdLink = screen.getByRole('button', { name: /run command/i });
    expect(runCmdLink).toHaveAttribute('href', '/commands?targets=acc-1%3Avm-1');

    // Metrics charts including conditional GPU chart
    expect(await screen.findByText('CPU Utilization (%)')).toBeInTheDocument();
    expect(screen.getByText('Memory Usage (GiB)')).toBeInTheDocument();
    expect(screen.getByText('Network I/O (KiB/s)')).toBeInTheDocument();
    expect(screen.getByText('Disk I/O (KiB/s)')).toBeInTheDocument();
    expect(screen.getByText('GPU Utilization (%) & VRAM (GiB)')).toBeInTheDocument();
    expect(screen.getByText('45.2%')).toBeInTheDocument();

    // Switch time range to 6h
    await user.click(screen.getByRole('button', { name: '6h' }));
    await waitFor(() => {
      expect(api.getVMMetrics).toHaveBeenCalledWith('acc-1', 'vm-1', '6h');
    });

    expect(await axe(container)).toHaveNoViolations();
  });

  it('switches to Disk & Storage tab and renders warning banner, meters, and volume metadata with zero axe violations', async () => {
    const { container } = renderPage();
    const user = userEvent.setup();

    expect(await screen.findByRole('heading', { name: 'alpha-sandbox' })).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: /disk & storage/i }));

    expect(await screen.findByText(/persistent volume is nearly full/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '/data' })).toBeInTheDocument();
    expect(screen.getByText('Storage Volume Metadata')).toBeInTheDocument();
    expect(screen.getByText('50 GiB')).toBeInTheDocument();
    expect(screen.getAllByRole('meter')).toHaveLength(2);

    expect(await axe(container)).toHaveNoViolations();
  });

  it('switches to Processes tab, supports sorting by CPU% and filtering, and passes axe', async () => {
    const { container } = renderPage();
    const user = userEvent.setup();

    expect(await screen.findByRole('heading', { name: 'alpha-sandbox' })).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: /processes/i }));

    expect(await screen.findByText('Live')).toBeInTheDocument();
    expect(screen.getByText('python3 train.py --epochs=50')).toBeInTheDocument();

    const getBodyCommands = () => {
      const rows = screen.getAllByRole('row').slice(1);
      return rows.map((row) => row.textContent ?? '');
    };

    // Sort by CPU% (numeric columns sort descending first, then ascending)
    const cpuSortBtn = screen.getByRole('button', { name: 'CPU%' });
    await user.click(cpuSortBtn);
    await waitFor(() => {
      const firstRowText = getBodyCommands()[0];
      expect(firstRowText).toContain('python3 train.py --epochs=50');
    });

    await user.click(cpuSortBtn);
    await waitFor(() => {
      const firstRowText = getBodyCommands()[0];
      expect(firstRowText).toContain('/sbin/init');
    });

    // Search filter
    const searchInput = screen.getByPlaceholderText(/filter command, user, pid/i);
    await user.type(searchInput, 'server.js');
    await waitFor(() => {
      const bodyRows = getBodyCommands();
      expect(bodyRows).toHaveLength(1);
      expect(bodyRows[0]).toContain('node server.js');
    });

    expect(await axe(container)).toHaveNoViolations();
  });

  it('switches to Console Logs & Ops tab, displays serial log and operations timeline, and passes axe', async () => {
    const { container } = renderPage();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);

    expect(await screen.findByRole('heading', { name: 'alpha-sandbox' })).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: /console logs & ops/i }));

    expect(await screen.findByText(/linux version 6\.8\.0-instabox/i)).toBeInTheDocument();
    expect(screen.getByText('Recent Operations (2)')).toBeInTheDocument();
    expect(screen.getByText(/busy_device: Active GPU context blocked suspend/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^copy$/i }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(mockLogs.console);
    });

    expect(await axe(container)).toHaveNoViolations();
  });

  it('switches to Ports & Details tab, renders quota meter, banners, diagnostics, port dialogs, and passes axe', async () => {
    const { container } = renderPage(
      { state: 'stopped' },
      { enabled: false, ports: mockPorts },
    );
    const user = userEvent.setup();

    expect(await screen.findByRole('heading', { name: 'alpha-sandbox' })).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: /ports & details \(2\)/i }));

    expect(await screen.findByText('Exposed Ports (2 / 16)')).toBeInTheDocument();
    expect(screen.getByText(/port publishing is not enabled/i)).toBeInTheDocument();
    expect(screen.getByText(/exposed endpoints return HTTP 503/i)).toBeInTheDocument();

    const manageLink = screen.getByRole('link', { name: /manage in ports/i });
    expect(manageLink).toHaveAttribute('href', '/ports?account=acc-1&vm=vm-1');

    // Metadata, labels, and diagnostics
    expect(screen.getByText('ubuntu-24.04 v3')).toBeInTheDocument();
    expect(screen.getByText('6.8.0-instabox')).toBeInTheDocument();
    expect(screen.getByText('env=prod')).toBeInTheDocument();
    expect(screen.getByText('team=infra')).toBeInTheDocument();
    expect(screen.getByText('Diagnostics')).toBeInTheDocument();
    expect(screen.getByText(/PID 4321/)).toBeInTheDocument();
    expect(screen.getByText(/Root partition crossed 95% threshold/)).toBeInTheDocument();
    expect(screen.getByText(/Sustained crypto mining signature detected/)).toBeInTheDocument();

    // Open PublishPortDialog
    await user.click(screen.getByRole('button', { name: /^publish port$/i }));
    expect(screen.getByTestId('publish-port-dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close Publish' }));

    // Open RotateTokenDialog -> TokenRevealDialog flow
    await user.click(screen.getByRole('button', { name: /^rotate$/i }));
    expect(screen.getByTestId('rotate-token-dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Confirm Rotate' }));
    expect(await screen.findByTestId('token-reveal-dialog')).toBeInTheDocument();
    expect(screen.getByText('Revealed token for :8080')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close Reveal' }));

    // Open UnpublishPortDialog
    await user.click(screen.getByRole('button', { name: 'Unpublish port 3000' }));
    expect(screen.getByTestId('unpublish-port-dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close Unpublish' }));

    expect(await axe(container)).toHaveNoViolations();
  });

  it('displays active operation Banner and invalidates VM queries when operation completes', async () => {
    const getVMSpy = vi.spyOn(api, 'getVM').mockResolvedValue({
      account: mockAccount,
      machine: mockMachine,
      ports: mockPorts,
    });
    vi.spyOn(api, 'getVMMetrics').mockResolvedValue(mockMetrics);
    vi.spyOn(api, 'getVMLogs').mockResolvedValue(mockLogs);

    function Harness() {
      const { recordOperation } = useActiveOps();
      const emit = (state: Operation['state']) => {
        recordOperation('acc-1', 'vm-1', {
          id: 'op-live',
          machineId: 'vm-1',
          type: 'resume',
          state,
          phase: state === 'running' ? 'booting' : undefined,
          createdAt: nowIso,
        });
      };

      return (
        <div>
          <button type="button" onClick={() => emit('running')}>
            Emit Running
          </button>
          <button type="button" onClick={() => emit('succeeded')}>
            Emit Succeeded
          </button>
          <Routes>
            <Route path="/accounts/:accountId/vms/:machineId" element={<VMDetailPage />} />
          </Routes>
        </div>
      );
    }

    const { container } = renderWithProviders(<Harness />, {
      initialEntries: ['/accounts/acc-1/vms/vm-1'],
    });
    const user = userEvent.setup();

    expect(await screen.findByRole('heading', { name: 'alpha-sandbox' })).toBeInTheDocument();
    const initialCalls = getVMSpy.mock.calls.length;

    await user.click(screen.getByRole('button', { name: 'Emit Running' }));
    const opBannerText = await screen.findByText(/Operation resume \(op-live\):/i);
    expect(opBannerText).toBeInTheDocument();
    expect(opBannerText).toHaveTextContent(/booting/i);

    await user.click(screen.getByRole('button', { name: 'Emit Succeeded' }));
    await waitFor(() => {
      expect(getVMSpy.mock.calls.length).toBeGreaterThan(initialCalls);
    });

    expect(await axe(container)).toHaveNoViolations();
  });

  it('renders Empty state when no metric samples exist and hides write actions for read-only accounts', async () => {
    vi.spyOn(api, 'getVM').mockResolvedValue({
      account: { ...mockAccount, canWrite: false, readOnly: true },
      machine: {
        ...mockMachine,
        storage: { ...mockMachine.storage!, mountPath: '/workspace' },
        lastOom: undefined,
        lastError: undefined,
        abuseLock: undefined,
      },
      ports: [],
    });
    vi.spyOn(api, 'getVMMetrics').mockResolvedValue({ metrics: [] });

    const { container } = renderWithProviders(
      <Routes>
        <Route path="/accounts/:accountId/vms/:machineId" element={<VMDetailPage />} />
      </Routes>,
      { initialEntries: ['/accounts/acc-1/vms/vm-1'] },
    );

    expect(await screen.findByRole('heading', { name: 'alpha-sandbox' })).toBeInTheDocument();
    expect(screen.getByText('50 GiB /workspace')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /run command/i })).not.toBeInTheDocument();
    expect(await screen.findByText('No metric samples recorded')).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });
});
