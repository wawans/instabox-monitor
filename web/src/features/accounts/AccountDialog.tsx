import { FileArrowUpIcon, KeyIcon, ShieldCheckIcon } from '@phosphor-icons/react';
import * as React from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel, FieldRoot } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { LayerDialog } from '@/components/ui/layer-dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { SensitiveInput } from '@/components/ui/sensitive-input';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { api, ApiError } from '@/lib/api';
import { parseClientPreview } from '@/lib/validators';
import type { Account, BulkCreateAccountsResponse, Org } from '@/types/instabox';

const DEFAULT_BASE_URL = 'https://api.instabox.sh';
const BULK_PLACEHOLDER = `Prod Workspace, ibk_xxxx_prod\nDev Personal, ibk_xxxx_dev, readonly\nibk_xxxx_bare_key_only`;

export interface AccountSavedInfo {
  kind: 'created' | 'updated' | 'bulk';
  title: string;
  description?: string;
  bulkResult?: BulkCreateAccountsResponse;
}

export interface AccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: Account | null;
  onSaved?: (info: AccountSavedInfo) => void | Promise<void>;
}

export function AccountDialog({
  open,
  onOpenChange,
  editing,
  onSaved,
}: AccountDialogProps) {
  const [mode, setMode] = React.useState<'single' | 'bulk'>('single');

  // Single account state
  const [name, setName] = React.useState(editing?.name ?? '');
  const [apiKey, setApiKey] = React.useState('');
  const [baseUrl, setBaseUrl] = React.useState(editing?.baseUrl ?? DEFAULT_BASE_URL);
  const [readOnly, setReadOnly] = React.useState(editing?.readOnly ?? false);
  const [enabled, setEnabled] = React.useState(editing?.enabled ?? true);
  const [testing, setTesting] = React.useState(false);
  const [testInfo, setTestInfo] = React.useState<{
    login: string;
    email: string;
    orgs: Org[];
  } | null>(null);

  // Bulk import state
  const [bulkRaw, setBulkRaw] = React.useState('');
  const [bulkBaseUrl, setBulkBaseUrl] = React.useState(DEFAULT_BASE_URL);
  const [bulkReadOnly, setBulkReadOnly] = React.useState(false);
  const [bulkValidate, setBulkValidate] = React.useState(true);
  const [bulkResult, setBulkResult] = React.useState<BulkCreateAccountsResponse | null>(null);

  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState('');

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (!open) return;
    setMode('single');
    setName(editing?.name ?? '');
    setApiKey('');
    setBaseUrl(editing?.baseUrl ?? DEFAULT_BASE_URL);
    setReadOnly(editing?.readOnly ?? false);
    setEnabled(editing?.enabled ?? true);
    setTesting(false);
    setTestInfo(null);
    setBulkRaw('');
    setBulkBaseUrl(DEFAULT_BASE_URL);
    setBulkReadOnly(false);
    setBulkValidate(true);
    setBulkResult(null);
    setSaving(false);
    setError('');
  }, [open, editing]);

  const previewRows = React.useMemo(() => parseClientPreview(bulkRaw), [bulkRaw]);

  const handleTest = async () => {
    setError('');
    setTestInfo(null);
    if (!apiKey.trim()) {
      setError('Enter an API key to test connection.');
      return;
    }
    setTesting(true);
    try {
      const res = await api.testAccount(apiKey.trim(), baseUrl.trim());
      setTestInfo({ login: res.me.login, email: res.me.email, orgs: res.orgs });
      if (!name.trim() && (res.me.login || res.me.email)) {
        setName(res.me.login || res.me.email);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Connection test failed');
    } finally {
      setTesting(false);
    }
  };

  const handleSingleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      if (editing) {
        const updated = await api.updateAccount(editing.id, {
          name: name.trim(),
          baseUrl: baseUrl.trim(),
          readOnly,
          enabled,
          ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
        });
        await onSaved?.({
          kind: 'updated',
          title: 'Account updated',
          description: updated.name || name.trim() || editing.name,
        });
      } else {
        const created = await api.createAccount({
          name: name.trim(),
          apiKey: apiKey.trim(),
          baseUrl: baseUrl.trim(),
          readOnly,
          enabled,
          validate: true,
        });
        await onSaved?.({
          kind: 'created',
          title: 'Account added',
          description: created.name || name.trim() || undefined,
        });
      }
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save account');
    } finally {
      setSaving(false);
    }
  };

  const handleBulkFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setBulkRaw(reader.result);
        setBulkResult(null);
        setError('');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const res = await api.bulkCreateAccounts({
        raw: bulkRaw,
        baseUrl: bulkBaseUrl.trim(),
        readOnly: bulkReadOnly,
        validate: bulkValidate,
      });
      setBulkResult(res);
      await onSaved?.({
        kind: 'bulk',
        title: 'Bulk import finished',
        description: `${res.created} created, ${res.skipped} skipped, ${res.failed} failed`,
        bulkResult: res,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Bulk import failed');
    } finally {
      setSaving(false);
    }
  };

  const isSingleView = Boolean(editing) || mode === 'single';
  const showBulkReport = !editing && mode === 'bulk' && Boolean(bulkResult);

  const singleForm = (
    <form id="account-single-form" onSubmit={(e) => void handleSingleSubmit(e)} className="space-y-4">
      <Field label="Account Name" required={false}>
        <Input
          name="accountName"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g., Prod Workspace (leave empty to auto-fill from /v1/me)"
        />
      </Field>

      <Field
        label={
          editing ? (
            <span className="inline-flex flex-wrap items-baseline gap-1.5">
              <span>InstaBox API Key</span>
              <span className="text-xs font-normal text-muted-foreground">
                (leave blank to keep {editing.keyHint})
              </span>
            </span>
          ) : (
            'InstaBox API Key'
          )
        }
        required={!editing ? true : undefined}
        description="Encrypted at rest with AES-256-GCM (APP_KEY). Write-only: never displayed in plaintext again."
      >
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <SensitiveInput
              name="apiKey"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              required={!editing}
              placeholder="ibk_..."
              autoComplete="off"
              spellCheck={false}
              toggleLabel="Toggle API key visibility"
              className="font-mono"
            />
          </div>
          <Button
            type="button"
            variant="secondary"
            disabled={!apiKey.trim()}
            loading={testing}
            icon={<ShieldCheckIcon aria-hidden />}
            onClick={() => void handleTest()}
          >
            Test
          </Button>
        </div>
      </Field>

      {testInfo && (
        <Alert
          variant="success"
          title={`Connected as ${testInfo.login || testInfo.email}`}
        >
          {testInfo.orgs.length > 0
            ? `Orgs: ${testInfo.orgs.map((o) => (o.tier ? `${o.name} (${o.tier})` : o.name)).join(', ')}`
            : 'Connection verified successfully.'}
        </Alert>
      )}

      <Field label="API Base URL" required>
        <Input
          name="baseUrl"
          type="url"
          value={baseUrl}
          onChange={(e) => setBaseUrl(e.target.value)}
          required
          className="font-mono"
        />
      </Field>

      <div className="grid gap-3 pt-1">
        <Field
          controlFirst
          label="Read-Only Mode"
          description="Disable Start, Stop, Pause, and Resume lifecycle actions."
        >
          <Switch checked={readOnly} onCheckedChange={setReadOnly} />
        </Field>

        {editing && (
          <Field
            controlFirst
            label="Enabled"
            description="Re-enabling resets the 401 authentication failure counter."
          >
            <Switch checked={enabled} onCheckedChange={setEnabled} />
          </Field>
        )}
      </div>
    </form>
  );

  const bulkForm = (
    <form id="account-bulk-form" onSubmit={(e) => void handleBulkSubmit(e)} className="space-y-4">
      <FieldRoot className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <FieldLabel>Paste CSV / Plain Text / JSON / YAML</FieldLabel>
          <Button
            type="button"
            size="xs"
            variant="secondary"
            icon={<FileArrowUpIcon aria-hidden />}
            onClick={() => fileInputRef.current?.click()}
          >
            Upload File
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.txt,.json,.yaml,.yml"
            aria-label="Upload accounts file"
            onChange={handleBulkFileUpload}
            hidden
            className="hidden"
          />
        </div>
        <Textarea
          rows={6}
          value={bulkRaw}
          onChange={(e) => setBulkRaw(e.target.value)}
          placeholder={BULK_PLACEHOLDER}
          spellCheck={false}
          className="font-mono text-xs"
        />
      </FieldRoot>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Default Base URL">
          <Input
            name="bulkBaseUrl"
            type="url"
            value={bulkBaseUrl}
            onChange={(e) => setBulkBaseUrl(e.target.value)}
            className="font-mono text-xs"
          />
        </Field>

        <div className="grid gap-2.5 self-end pb-0.5">
          <Field controlFirst label="Validate API keys via /v1/me before saving">
            <Switch checked={bulkValidate} onCheckedChange={setBulkValidate} />
          </Field>
          <Field controlFirst label="Mark all imported accounts as Read-Only">
            <Switch checked={bulkReadOnly} onCheckedChange={setBulkReadOnly} />
          </Field>
        </div>
      </div>

      {previewRows.length > 0 && (
        <div className="space-y-2 rounded-lg bg-recessed p-3 ring-1 ring-border">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-foreground">
              Preview ({previewRows.length} entries detected)
            </span>
            <span className="text-muted-foreground">Duplicates are automatically skipped</span>
          </div>
          <ScrollArea className="max-h-36">
            <div className="space-y-1 pr-2 font-mono text-xs">
              {previewRows.map((row, idx) => (
                <div
                  key={`${row.keyMask}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-md bg-card px-2.5 py-1.5 ring-1 ring-border"
                >
                  <span className="truncate text-foreground">{row.name}</span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="text-muted-foreground">{row.keyMask}</span>
                    {(row.readOnly || bulkReadOnly) && <Badge variant="neutral">RO</Badge>}
                    {row.duplicateInBatch && <Badge variant="warning">dup</Badge>}
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        </div>
      )}
    </form>
  );

  const bulkReport = bulkResult ? (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">
          Processed {bulkResult.total} {bulkResult.total === 1 ? 'entry' : 'entries'}
        </span>
        <Button
          type="button"
          variant="secondary"
          size="xs"
          onClick={() => {
            setBulkResult(null);
            setBulkRaw('');
            setError('');
          }}
        >
          Import More
        </Button>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center font-mono">
        <div className="rounded-lg bg-success-tint p-3 text-success-tint-foreground ring-1 ring-success/25">
          <div className="text-lg font-semibold tabular-nums">{bulkResult.created}</div>
          <div className="text-xs">Created</div>
        </div>
        <div className="rounded-lg bg-warning-tint p-3 text-warning-tint-foreground ring-1 ring-warning/30">
          <div className="text-lg font-semibold tabular-nums">{bulkResult.skipped}</div>
          <div className="text-xs">Skipped</div>
        </div>
        <div className="rounded-lg bg-destructive-tint p-3 text-destructive-tint-foreground ring-1 ring-destructive/25">
          <div className="text-lg font-semibold tabular-nums">{bulkResult.failed}</div>
          <div className="text-xs">Failed</div>
        </div>
      </div>

      <ScrollArea className="max-h-56">
        <div className="space-y-1.5 pr-2">
          {bulkResult.results.map((r) => (
            <div
              key={r.index}
              className="flex items-center justify-between gap-3 rounded-md bg-card px-3 py-2 ring-1 ring-border"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-1.5 text-xs font-semibold text-foreground">
                  <span className="truncate">{r.name || `Row #${r.index + 1}`}</span>
                  {r.keyHint && (
                    <span className="font-mono font-normal text-muted-foreground">
                      {r.keyHint}
                    </span>
                  )}
                </div>
                {r.reason && (
                  <p className="truncate text-xs text-muted-foreground">{r.reason}</p>
                )}
              </div>
              <Badge
                variant={
                  r.status === 'created'
                    ? 'success'
                    : r.status === 'skipped'
                      ? 'warning'
                      : 'danger'
                }
                className="uppercase"
              >
                {r.status}
              </Badge>
            </div>
          ))}
        </div>
      </ScrollArea>
    </div>
  ) : null;

  return (
    <LayerDialog.Root
      open={open}
      onOpenChange={(next) => onOpenChange(next)}
      dismissDisabled={saving}
    >
      <LayerDialog.Content size="lg">
        <LayerDialog.Title className="flex items-center gap-2">
          <KeyIcon className="size-4 text-primary" aria-hidden />
          <span>{editing ? `Edit Account: ${editing.name}` : 'Add InstaBox Account'}</span>
        </LayerDialog.Title>
        <LayerDialog.Description>
          {editing
            ? 'Update account settings, rotate the API key, or re-enable syncing.'
            : 'Connect a single InstaBox API key or batch-import multiple accounts from CSV, plain text, JSON, or YAML.'}
        </LayerDialog.Description>

        <LayerDialog.Body className="space-y-4">
          {error && <Alert variant="destructive">{error}</Alert>}

          {editing ? (
            singleForm
          ) : (
            <Tabs
              value={mode}
              onValueChange={(next) => {
                setMode(next as 'single' | 'bulk');
                setError('');
              }}
              className="min-w-0"
            >
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="single" className="min-w-0">
                  Single Account
                </TabsTrigger>
                <TabsTrigger value="bulk" className="min-w-0">
                  <span>
                    Bulk Import
                    <span className="hidden sm:inline"> (CSV / JSON / YAML)</span>
                  </span>
                </TabsTrigger>
              </TabsList>

              <TabsContent value="single">{singleForm}</TabsContent>
              <TabsContent value="bulk">{showBulkReport ? bulkReport : bulkForm}</TabsContent>
            </Tabs>
          )}
        </LayerDialog.Body>

        {showBulkReport ? (
          <LayerDialog.Actions dismissLabel="Done" />
        ) : (
          <LayerDialog.Actions dismissLabel="Cancel">
            {isSingleView ? (
              <LayerDialog.Action type="submit" form="account-single-form" loading={saving}>
                {editing ? 'Save Changes' : 'Add Account'}
              </LayerDialog.Action>
            ) : (
              <LayerDialog.Action
                type="submit"
                form="account-bulk-form"
                loading={saving}
                disabled={!bulkRaw.trim()}
              >
                Import {previewRows.length > 0 ? `${previewRows.length} Accounts` : 'Accounts'}
              </LayerDialog.Action>
            )}
          </LayerDialog.Actions>
        )}
      </LayerDialog.Content>
    </LayerDialog.Root>
  );
}
