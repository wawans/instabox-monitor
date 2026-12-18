import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { AccountCard } from '@/features/accounts/AccountCard';
import { AccountDialog } from '@/features/accounts/AccountDialog';
import { AccountsPage } from '@/features/accounts/AccountsPage';
import { RemoveAccountDialog } from '@/features/accounts/RemoveAccountDialog';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/queryKeys';
import type { Account, ActivityEvent } from '@/types/instabox';
import { createTestQueryClient, renderWithProviders } from './test-utils';

function makeAccount(overrides: Partial<Account> = {}): Account {
  return {
    id: 'acc-1',
    name: 'Prod Workspace',
    baseUrl: 'https://api.instabox.sh',
    keyHint: 'ibk_••••9a1f',
    enabled: true,
    readOnly: false,
    writeCapable: true,
    canWrite: true,
    source: 'ui',
    userLogin: 'alice',
    userEmail: 'alice@example.com',
    orgs: [
      {
        id: 'org-1',
        kind: 'team',
        name: 'Acme Core',
        personal: false,
        role: 'owner',
        tier: 'pro',
        limits: {
          maxMachines: 10,
          maxRunning: 5,
          maxDiskGiB: 100,
          maxSnapshots: 20,
          maxStoredGiB: 50,
          maxVCPUs: 32,
        },
        usage: {
          machines: 4,
          running: 2,
          allocatedDiskGiB: 20,
          snapshots: 3,
        },
      },
    ],
    lastSyncAt: new Date(Date.now() - 30_000).toISOString(),
    lastSyncStatus: 'ok',
    lastError: '',
    consecutiveAuthFailures: 0,
    maxAuthFailures: 3,
    disabledReason: '',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

function makeEvent(overrides: Partial<ActivityEvent> = {}): ActivityEvent {
  return {
    id: 1,
    accountId: 'acc-1',
    eventType: 'lifecycle',
    detail: 'Started sandbox alpha-box',
    createdAt: new Date(Date.now() - 120_000).toISOString(),
    ...overrides,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('AccountCard', () => {
  it('renders account metadata, badges, org quota meters, and triggers actions', async () => {
    const account = makeAccount({ source: 'seed' });
    const onSync = vi.fn();
    const onToggleEnabled = vi.fn();
    const onEdit = vi.fn();
    const onRemove = vi.fn();

    const { container } = renderWithProviders(
      <AccountCard
        account={account}
        onSync={onSync}
        onToggleEnabled={onToggleEnabled}
        onEdit={onEdit}
        onRemove={onRemove}
      />,
    );

    expect(screen.getByText('Prod Workspace')).toBeInTheDocument();
    expect(screen.getByText('Config')).toBeInTheDocument();
    expect(screen.getByText('Read+Write')).toBeInTheDocument();
    expect(screen.getByText('Healthy')).toBeInTheDocument();
    expect(screen.getByText(/ibk_••••9a1f · @alice/)).toBeInTheDocument();

    // Org quotas with tier badge and Meter gauges
    expect(screen.getByText('Acme Core')).toBeInTheDocument();
    expect(screen.getByText('pro')).toBeInTheDocument();
    expect(screen.getByText('4/10')).toBeInTheDocument();
    expect(screen.getByText('2/5')).toBeInTheDocument();
    expect(screen.getByText('20/50 GiB')).toBeInTheDocument();
    expect(screen.getAllByRole('meter')).toHaveLength(3);

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /disable/i }));
    expect(onToggleEnabled).toHaveBeenCalledWith(account);

    await user.click(screen.getByRole('button', { name: /sync/i }));
    expect(onSync).toHaveBeenCalledWith(account);

    await user.click(screen.getByRole('button', { name: /edit/i }));
    expect(onEdit).toHaveBeenCalledWith(account);

    await user.click(screen.getByRole('button', { name: /remove/i }));
    expect(onRemove).toHaveBeenCalledWith(account);

    expect(await axe(container)).toHaveNoViolations();
  });

  it('renders auto_disabled recovery banner with failure count and Update Key action', async () => {
    const account = makeAccount({
      enabled: false,
      lastSyncStatus: 'auto_disabled',
      consecutiveAuthFailures: 3,
      maxAuthFailures: 3,
      disabledReason: 'HTTP 401 Unauthorized: API key revoked',
    });
    const onEdit = vi.fn();

    const { container } = renderWithProviders(
      <AccountCard
        account={account}
        onSync={vi.fn()}
        onToggleEnabled={vi.fn()}
        onEdit={onEdit}
        onRemove={vi.fn()}
      />,
    );

    expect(screen.getByText('Auto-Disabled (401)')).toBeInTheDocument();
    expect(screen.getByText('Auto-Disabled (3/3 auth failures)')).toBeInTheDocument();
    expect(screen.getByText('HTTP 401 Unauthorized: API key revoked')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /update key/i }));
    expect(onEdit).toHaveBeenCalledWith(account);
    expect(screen.getByRole('button', { name: /sync/i })).toBeDisabled();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('renders key_error recovery banner with Re-enter Key action', async () => {
    const account = makeAccount({
      lastSyncStatus: 'key_error',
      lastError: 'cipher: message authentication failed',
    });
    const onEdit = vi.fn();

    const { container } = renderWithProviders(
      <AccountCard
        account={account}
        onSync={vi.fn()}
        onToggleEnabled={vi.fn()}
        onEdit={onEdit}
        onRemove={vi.fn()}
      />,
    );

    expect(screen.getByText('Key Error')).toBeInTheDocument();
    expect(screen.getByText('APP_KEY Decryption Error')).toBeInTheDocument();
    expect(
      screen.getByText(/Poller paused; cached snapshot preserved/i),
    ).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /re-enter key/i }));
    expect(onEdit).toHaveBeenCalledWith(account);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('renders generic lastError alert and Scope Read-Only badge when applicable', async () => {
    const account = makeAccount({
      readOnly: false,
      writeCapable: false,
      canWrite: false,
      lastSyncStatus: 'rate_limited',
      lastError: '429 Too Many Requests: retry after 60s',
      orgs: [],
    });

    const { container } = renderWithProviders(
      <AccountCard
        account={account}
        onSync={vi.fn()}
        onToggleEnabled={vi.fn()}
        onEdit={vi.fn()}
        onRemove={vi.fn()}
      />,
    );

    expect(screen.getByText('Scope Read-Only')).toBeInTheDocument();
    expect(screen.getByText('429 Too Many Requests: retry after 60s')).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('AccountDialog', () => {
  it('tests API key connection, auto-fills name from /v1/me, creates account, and passes axe', async () => {
    const testSpy = vi.spyOn(api, 'testAccount').mockResolvedValueOnce({
      ok: true,
      me: { login: 'dev-ops', email: 'ops@example.com', name: 'Dev Ops' },
      orgs: [
        {
          id: 'org-1',
          kind: 'team',
          name: 'Infra',
          personal: false,
          role: 'admin',
          tier: 'team',
        },
      ],
    });
    const createSpy = vi.spyOn(api, 'createAccount').mockResolvedValueOnce(
      makeAccount({ id: 'acc-new', name: 'dev-ops' }),
    );
    const onOpenChange = vi.fn();
    const onSaved = vi.fn();

    const { baseElement } = renderWithProviders(
      <AccountDialog
        open={true}
        onOpenChange={onOpenChange}
        editing={null}
        onSaved={onSaved}
      />,
    );

    const user = userEvent.setup();

    const keyInput = screen.getByLabelText(/instabox api key/i, { selector: 'input' });
    await user.type(keyInput, 'ibk_test_secret_123456');

    await user.click(screen.getByRole('button', { name: /^test$/i }));

    await waitFor(() => {
      expect(testSpy).toHaveBeenCalledWith('ibk_test_secret_123456', 'https://api.instabox.sh');
      expect(screen.getByText('Connected as dev-ops')).toBeInTheDocument();
      expect(screen.getByText('Orgs: Infra (team)')).toBeInTheDocument();
    });

    const nameInput = screen.getByLabelText(/account name/i, { selector: 'input' });
    expect(nameInput).toHaveValue('dev-ops');

    expect(await axe(baseElement)).toHaveNoViolations();

    await user.click(screen.getByRole('button', { name: /add account/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith({
        name: 'dev-ops',
        apiKey: 'ibk_test_secret_123456',
        baseUrl: 'https://api.instabox.sh',
        readOnly: false,
        enabled: true,
        validate: true,
      });
      expect(onSaved).toHaveBeenCalled();
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
  });

  it('switches to Bulk Import tab, renders live preview with masked keys, RO and dup badges, and shows post-import report', async () => {
    const bulkSpy = vi.spyOn(api, 'bulkCreateAccounts').mockResolvedValueOnce({
      total: 3,
      created: 1,
      skipped: 1,
      failed: 1,
      results: [
        {
          index: 0,
          name: 'Prod Workspace',
          keyHint: 'ibk_••••1111',
          accountId: 'acc-10',
          status: 'created',
        },
        {
          index: 1,
          name: 'Prod Dup',
          keyHint: 'ibk_••••1111',
          status: 'skipped',
          reason: 'Duplicate API key',
        },
        {
          index: 2,
          name: 'Broken Key',
          keyHint: 'ibk_••••9999',
          status: 'failed',
          reason: '401 Unauthorized',
        },
      ],
    });
    const onOpenChange = vi.fn();
    const onSaved = vi.fn();

    const { baseElement } = renderWithProviders(
      <AccountDialog
        open={true}
        onOpenChange={onOpenChange}
        editing={null}
        onSaved={onSaved}
      />,
    );

    const user = userEvent.setup();
    await user.click(screen.getByRole('tab', { name: /bulk import/i }));

    const textarea = screen.getByLabelText(/paste csv/i);
    const bulkText = [
      'Prod Workspace, ibk_live_alpha_1111',
      'Prod Dup, ibk_live_alpha_1111, readonly',
      'Broken Key, ibk_live_gamma_9999',
    ].join('\n');
    fireEvent.change(textarea, { target: { value: bulkText } });

    expect(screen.getByText('Preview (3 entries detected)')).toBeInTheDocument();
    expect(screen.getAllByText('ibk_••••1111')).toHaveLength(2);
    expect(screen.getByText('ibk_••••9999')).toBeInTheDocument();
    expect(screen.getByText('RO')).toBeInTheDocument();
    expect(screen.getByText('dup')).toBeInTheDocument();

    expect(await axe(baseElement)).toHaveNoViolations();

    await user.click(screen.getByRole('button', { name: /import 3 accounts/i }));

    await waitFor(() => {
      expect(bulkSpy).toHaveBeenCalledWith({
        raw: bulkText,
        baseUrl: 'https://api.instabox.sh',
        readOnly: false,
        validate: true,
      });
      expect(onSaved).toHaveBeenCalled();
    });

    expect(screen.getByText('Created')).toBeInTheDocument();
    expect(screen.getByText('Skipped')).toBeInTheDocument();
    expect(screen.getByText('Failed')).toBeInTheDocument();
    expect(screen.getByText('Duplicate API key')).toBeInTheDocument();
    expect(screen.getByText('401 Unauthorized')).toBeInTheDocument();
    expect(screen.getByText('created')).toBeInTheDocument();
    expect(screen.getByText('skipped')).toBeInTheDocument();
    expect(screen.getByText('failed')).toBeInTheDocument();

    expect(await axe(baseElement)).toHaveNoViolations();

    const dialog = screen.getByRole('dialog');
    const surface = dialog.querySelector('[data-slot="layer-dialog-surface"]');
    const actions = dialog.querySelector('[data-slot="layer-dialog-actions"]');
    expect(surface).not.toBeNull();
    expect(actions).not.toBeNull();
    expect(surface?.contains(actions)).toBe(false);
    expect(within(actions as HTMLElement).getByRole('button', { name: /^done$/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^done$/i }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('supports editing an existing account with Enabled switch and optional API key rotation', async () => {
    const existing = makeAccount({
      id: 'acc-edit',
      name: 'Staging',
      enabled: false,
      readOnly: true,
      lastSyncStatus: 'auto_disabled',
    });
    const updateSpy = vi.spyOn(api, 'updateAccount').mockResolvedValueOnce({
      ...existing,
      name: 'Staging Updated',
      enabled: true,
    });
    const onOpenChange = vi.fn();
    const onSaved = vi.fn();

    const { baseElement } = renderWithProviders(
      <AccountDialog
        open={true}
        onOpenChange={onOpenChange}
        editing={existing}
        onSaved={onSaved}
      />,
    );

    expect(screen.getByText('Edit Account: Staging')).toBeInTheDocument();
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();

    const user = userEvent.setup();
    const nameInput = screen.getByLabelText(/account name/i, { selector: 'input' });
    await user.clear(nameInput);
    await user.type(nameInput, 'Staging Updated');

    const enabledSwitch = screen.getByRole('switch', { name: /^enabled$/i });
    expect(enabledSwitch).not.toBeChecked();
    await user.click(enabledSwitch);
    expect(enabledSwitch).toBeChecked();

    expect(await axe(baseElement)).toHaveNoViolations();

    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith('acc-edit', {
        name: 'Staging Updated',
        baseUrl: 'https://api.instabox.sh',
        readOnly: true,
        enabled: true,
      });
      expect(onSaved).toHaveBeenCalled();
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
  });

  it('loads accounts from an uploaded CSV file in Bulk Import mode', async () => {
    renderWithProviders(
      <AccountDialog open={true} onOpenChange={vi.fn()} editing={null} onSaved={vi.fn()} />,
    );

    const user = userEvent.setup();
    await user.click(screen.getByRole('tab', { name: /bulk import/i }));

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).toBeTruthy();

    const csvFile = new File(
      ['name,apiKey,mode\nEdge Node,ibk_edge_secret_4422,readonly'],
      'accounts.csv',
      { type: 'text/csv' },
    );
    fireEvent.change(fileInput, { target: { files: [csvFile] } });

    expect(await screen.findByText('Preview (1 entries detected)')).toBeInTheDocument();
    expect(screen.getByText('Edge Node')).toBeInTheDocument();
    expect(screen.getByText('ibk_••••4422')).toBeInTheDocument();
    expect(screen.getByText('RO')).toBeInTheDocument();
  });
});

describe('RemoveAccountDialog', () => {
  it('supports 1-click removal (requireConfirmation=false) and shows warning alert for seeded accounts', async () => {
    const seededAccount = makeAccount({ name: 'Seeded Prod', source: 'seed' });
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();

    const { baseElement } = renderWithProviders(
      <RemoveAccountDialog
        account={seededAccount}
        open={true}
        onOpenChange={onOpenChange}
        onConfirm={onConfirm}
      />,
    );

    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByRole('heading', { name: 'Remove Account' })).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Seeded from configuration/i),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/will be re-created on restart unless removed/i),
    ).toBeInTheDocument();

    // No typed confirmation input required (locked decision #3)
    expect(within(dialog).queryByRole('textbox')).not.toBeInTheDocument();

    const confirmBtn = within(dialog).getByRole('button', { name: /remove account/i });
    expect(confirmBtn).toBeEnabled();

    expect(await axe(baseElement)).toHaveNoViolations();

    const user = userEvent.setup();
    await user.click(confirmBtn);
    await waitFor(() => {
      expect(onConfirm).toHaveBeenCalledTimes(1);
    });
  });

  it('omits seed warning for UI-created accounts', () => {
    const uiAccount = makeAccount({ name: 'UI Personal', source: 'ui' });
    renderWithProviders(
      <RemoveAccountDialog
        account={uiAccount}
        open={true}
        onOpenChange={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );

    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).queryByText(/Seeded from configuration/i)).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /remove account/i })).toBeEnabled();
  });
});

describe('AccountsPage', () => {
  it('loads accounts and activity, invalidates queries on sync/delete, and passes axe', async () => {
    const acc1 = makeAccount({ id: 'acc-1', name: 'Prod Workspace' });
    const acc2 = makeAccount({
      id: 'acc-2',
      name: 'Backup Key',
      source: 'seed',
      enabled: false,
      lastSyncStatus: 'auto_disabled',
      consecutiveAuthFailures: 3,
      maxAuthFailures: 3,
      disabledReason: '401 Unauthorized',
      orgs: [],
    });

    vi.spyOn(api, 'listAccounts').mockResolvedValue({
      accounts: [acc1, acc2],
      seedMode: 'sync',
    });
    vi.spyOn(api, 'getActivity').mockResolvedValue({
      events: [
        makeEvent({ id: 1, eventType: 'lifecycle', detail: 'Started alpha-box' }),
        makeEvent({
          id: 2,
          eventType: 'account_auto_disabled',
          detail: 'Backup Key auto-disabled after 3 auth failures',
        }),
      ],
    });
    const syncSpy = vi.spyOn(api, 'syncAccount').mockResolvedValue({ ok: true });
    const deleteSpy = vi.spyOn(api, 'deleteAccount').mockResolvedValue({ ok: true });

    const queryClient = createTestQueryClient();
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const { container } = renderWithProviders(<AccountsPage />, { queryClient });

    expect(await screen.findByText('Connected Accounts')).toBeInTheDocument();
    expect(await screen.findByText('Prod Workspace')).toBeInTheDocument();
    expect(screen.getByText('Backup Key')).toBeInTheDocument();
    expect(screen.getByText('sync')).toBeInTheDocument();
    expect(screen.getByText('Recent Fleet Activity')).toBeInTheDocument();
    expect(screen.getByText('Started alpha-box')).toBeInTheDocument();
    expect(
      screen.getByText('Backup Key auto-disabled after 3 auth failures'),
    ).toBeInTheDocument();

    expect(await axe(container)).toHaveNoViolations();

    const user = userEvent.setup();
    const syncButtons = screen.getAllByRole('button', { name: /^sync$/i });
    await user.click(syncButtons[0]);

    await waitFor(() => {
      expect(syncSpy).toHaveBeenCalledWith('acc-1');
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.accounts });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.activity });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.fleet });
    });

    // Remove seeded account via 1-click DeleteResourceDialog
    const removeButtons = screen.getAllByRole('button', { name: /^remove$/i });
    await user.click(removeButtons[1]);

    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/Seeded from configuration/i)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /remove account/i }));

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith('acc-2');
    });
  });

  it('honors ?add=1 deep link to open AccountDialog immediately, strips add param, and renders Empty state when 0 accounts', async () => {
    vi.spyOn(api, 'listAccounts').mockResolvedValue({
      accounts: [],
      seedMode: 'once',
    });
    vi.spyOn(api, 'getActivity').mockResolvedValue({
      events: [],
    });

    function LocationProbe() {
      const loc = useLocation();
      return <output data-testid="loc-search">{loc.search}</output>;
    }

    renderWithProviders(
      <>
        <AccountsPage />
        <LocationProbe />
      </>,
      { initialEntries: ['/accounts?add=1&keep=yes'] },
    );

    expect(await screen.findByText('Add InstaBox Account')).toBeInTheDocument();
    expect(await screen.findByText('No Accounts Configured')).toBeInTheDocument();
    expect(screen.getByText('once')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId('loc-search')).toHaveTextContent('?keep=yes');
    });
  });
});
