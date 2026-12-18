import { GlobeIcon, LockIcon, ShieldWarningIcon } from '@phosphor-icons/react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FieldDescription, FieldError, FieldLabel, FieldRoot } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { LayerDialog } from '@/components/ui/layer-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { api, ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';
import { validatePortInput } from '@/lib/validators';
import type { FleetMachine, PublicPort } from '@/types/instabox';
import { TokenRevealContent } from './TokenRevealDialog';
import type { PublishPortDialogProps } from './types';

const PORT_PRESETS = [3000, 5173, 8080] as const;

export function PublishPortDialog({
  isOpen,
  onClose,
  fleet,
  fixedTarget,
  editingPort,
  existingPorts = [],
  defaultAccountId,
  defaultMachineId,
  onSwitchToEdit,
  onPublished,
}: PublishPortDialogProps) {
  const isEdit = Boolean(editingPort);
  const protocolLabelId = useId();
  const accessLabelId = useId();

  const [accountId, setAccountId] = useState('');
  const [machineId, setMachineId] = useState('');
  const [portInput, setPortInput] = useState('3000');
  const [nameInput, setNameInput] = useState('');
  const [protocol, setProtocol] = useState<'http' | 'tcp'>('http');
  const [access, setAccess] = useState<'public' | 'private'>('public');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [revealedPort, setRevealedPort] = useState<PublicPort | null>(null);

  const accounts = useMemo(() => fleet?.accounts ?? [], [fleet?.accounts]);
  const machines = useMemo(() => fleet?.machines ?? [], [fleet?.machines]);

  // Keep latest fleet arrays in a ref so background fleet refreshes while the
  // dialog is open (e.g. after publishing a private port) never wipe state.
  const fleetRef = useRef({ accounts, machines });
  fleetRef.current = { accounts, machines };

  const fixedAccountId = fixedTarget?.accountId;
  const fixedMachineId = fixedTarget?.machineId;

  useEffect(() => {
    if (!isOpen) {
      setRevealedPort(null);
      setSubmitError('');
      setSubmitting(false);
      return;
    }

    setSubmitError('');
    setRevealedPort(null);
    setSubmitting(false);

    if (editingPort) {
      setAccountId(editingPort.accountId || fixedAccountId || '');
      setMachineId(editingPort.machineId || fixedMachineId || '');
      setPortInput(String(editingPort.port));
      setNameInput(editingPort.name || '');
      const proto = editingPort.protocol === 'tcp' ? 'tcp' : 'http';
      setProtocol(proto);
      setAccess(proto === 'tcp' ? 'public' : editingPort.access);
      return;
    }

    if (fixedAccountId !== undefined && fixedMachineId !== undefined) {
      setAccountId(fixedAccountId);
      setMachineId(fixedMachineId);
    } else {
      const { accounts: currentAccounts, machines: currentMachines } = fleetRef.current;
      const preferredAccount =
        currentAccounts.find((a) => a.id === defaultAccountId) ||
        currentAccounts.find((a) => a.canWrite && a.enabled) ||
        currentAccounts[0];
      const nextAccId = preferredAccount?.id || '';
      setAccountId(nextAccId);
      const matchingVMs = currentMachines.filter((m) => m.accountId === nextAccId);
      const preferredVM = matchingVMs.find((m) => m.id === defaultMachineId) || matchingVMs[0];
      setMachineId(preferredVM?.id || '');
    }

    setPortInput('3000');
    setNameInput('');
    setProtocol('http');
    setAccess('public');
  }, [isOpen, editingPort, fixedAccountId, fixedMachineId, defaultAccountId, defaultMachineId]);

  // If fleet loads asynchronously after the dialog opened without a target,
  // hydrate the default account and VM without clobbering user input.
  useEffect(() => {
    if (!isOpen || fixedTarget || editingPort || accountId || accounts.length === 0) return;
    const preferredAccount =
      accounts.find((a) => a.id === defaultAccountId) ||
      accounts.find((a) => a.canWrite && a.enabled) ||
      accounts[0];
    const nextAccId = preferredAccount?.id || '';
    setAccountId(nextAccId);
    const matchingVMs = machines.filter((m) => m.accountId === nextAccId);
    const preferredVM = matchingVMs.find((m) => m.id === defaultMachineId) || matchingVMs[0];
    setMachineId(preferredVM?.id || '');
  }, [isOpen, fixedTarget, editingPort, accountId, accounts, machines, defaultAccountId, defaultMachineId]);

  const accountVMs: FleetMachine[] = useMemo(
    () => machines.filter((m) => m.accountId === accountId),
    [machines, accountId],
  );

  const accountItems = useMemo(() => {
    const map: Record<string, string> = {};
    for (const acc of accounts) {
      map[acc.id] = `${acc.name}${!acc.canWrite ? ' (Read-Only / No Write)' : ''}`;
    }
    return map;
  }, [accounts]);

  const vmItems = useMemo(() => {
    const map: Record<string, string> = {};
    for (const vm of accountVMs) {
      map[vm.id] = `${vm.name} (${vm.state}) · ${vm.portsCount}/16`;
    }
    return map;
  }, [accountVMs]);

  const selectedAccount = accounts.find((a) => a.id === accountId);
  const selectedVM = accountVMs.find((m) => m.id === machineId);

  const resolvedAccountName =
    fixedTarget?.accountName || selectedAccount?.name || editingPort?.accountName || accountId;
  const resolvedMachineName =
    fixedTarget?.machineName || selectedVM?.name || editingPort?.machineName || machineId;
  const resolvedMachineState =
    fixedTarget?.machineState || selectedVM?.state || editingPort?.machineState || '';
  const resolvedPortsCount =
    fixedTarget?.portsCount !== undefined ? fixedTarget.portsCount : selectedVM?.portsCount;
  const resolvedCanWrite =
    fixedTarget?.canWrite !== undefined
      ? fixedTarget.canWrite
      : selectedAccount
        ? selectedAccount.canWrite
        : editingPort?.canWrite ?? true;

  const portValidation = validatePortInput(portInput);
  const existingMatch = useMemo(() => {
    if (isEdit || !portValidation.port || !machineId) return undefined;
    return existingPorts.find(
      (p) =>
        (!p.accountId || !accountId || p.accountId === accountId) &&
        p.machineId === machineId &&
        p.port === portValidation.port,
    );
  }, [isEdit, existingPorts, accountId, machineId, portValidation.port]);

  const protocolConflict = Boolean(
    existingMatch && existingMatch.protocol.toLowerCase() !== protocol,
  );
  const quotaReached =
    !isEdit && !existingMatch && resolvedPortsCount !== undefined && resolvedPortsCount >= 16;
  const accessChanged = isEdit && editingPort ? access !== editingPort.access : false;

  const submitDisabled =
    submitting ||
    !accountId ||
    !machineId ||
    !resolvedCanWrite ||
    quotaReached ||
    protocolConflict ||
    (!isEdit && Boolean(portValidation.error));

  const handleAccountChange = (nextAccId: string | null) => {
    const val = nextAccId ?? '';
    setAccountId(val);
    const nextVMs = machines.filter((m) => m.accountId === val);
    setMachineId(nextVMs[0]?.id || '');
  };

  const handleProtocolChange = (nextProto: 'http' | 'tcp') => {
    if (isEdit) return;
    setProtocol(nextProto);
    if (nextProto === 'tcp') {
      setAccess('public');
    }
  };

  const handleClose = () => {
    if (submitting) return;
    setRevealedPort(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitDisabled) return;

    const portNum = isEdit && editingPort ? editingPort.port : portValidation.port!;
    setSubmitting(true);
    setSubmitError('');

    try {
      const result = await api.publishPort(accountId, machineId, {
        port: portNum,
        name: nameInput.trim(),
        protocol,
        access: protocol === 'tcp' ? 'public' : access,
        machineName: resolvedMachineName,
      });
      onPublished(result);
      if (result.token || result.tokenUrl) {
        setRevealedPort(result);
      } else {
        onClose();
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setSubmitError(err.hint ? `${err.message} (${err.hint})` : err.message);
      } else {
        setSubmitError('Failed to save published port');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <LayerDialog.Root
      open={isOpen}
      dismissDisabled={submitting}
      onOpenChange={(open) => {
        if (!open) handleClose();
      }}
    >
      <LayerDialog.Content size="base">
        <LayerDialog.Title className="flex items-center gap-2">
          {revealedPort ? (
            <>
              <ShieldWarningIcon className="size-4 text-warning" aria-hidden />
              <span>One-Time Private Port Credentials</span>
            </>
          ) : (
            <>
              <GlobeIcon className="size-4 text-primary" aria-hidden />
              <span>{isEdit ? `Edit Port :${editingPort?.port}` : 'Publish Sandbox Port'}</span>
            </>
          )}
        </LayerDialog.Title>

        <LayerDialog.Description>
          {revealedPort ? (
            <>
              Port <code className="font-mono font-semibold text-foreground">:{revealedPort.port}</code>
              {revealedPort.name ? ` (${revealedPort.name})` : ''}
              {resolvedMachineName ? (
                <>
                  {' '}
                  on <code className="font-mono font-semibold text-foreground">{resolvedMachineName}</code>
                </>
              ) : null}
            </>
          ) : isEdit ? (
            'Update port label or access mode. Port number and protocol cannot be modified.'
          ) : (
            'Expose a sandbox TCP or HTTP service via InstaBox public ingress.'
          )}
        </LayerDialog.Description>

        <LayerDialog.Body className={revealedPort ? undefined : 'pt-1'}>
          {revealedPort ? (
            <TokenRevealContent port={revealedPort} />
          ) : (
            <form
              id="publish-port-form"
              noValidate
              onSubmit={(e) => void handleSubmit(e)}
              className="grid gap-4"
            >
                {!resolvedCanWrite && (
                  <Alert variant="warning" title="Read-only account">
                    Account <span className="font-semibold">{resolvedAccountName}</span> is disabled, read-only, or
                    lacks <code className="font-mono">machines:write</code> scope.
                  </Alert>
                )}

                {fixedTarget || isEdit ? (
                  <div className="grid grid-cols-1 gap-3 rounded-lg bg-recessed p-3 text-xs ring-1 ring-border sm:grid-cols-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-muted-foreground">Account</div>
                      <div className="mt-1 truncate font-semibold text-foreground">{resolvedAccountName}</div>
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-muted-foreground">
                        <span>Target Sandbox</span>
                        {resolvedPortsCount !== undefined && (
                          <Badge
                            variant={quotaReached ? 'danger' : 'neutral'}
                            className="px-1.5 py-0 font-mono text-[10px] tabular-nums"
                          >
                            {resolvedPortsCount}/16 ports
                          </Badge>
                        )}
                      </div>
                      <div className="mt-1 truncate font-mono font-semibold text-foreground">
                        {resolvedMachineName}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <FieldRoot className="flex flex-col gap-1.5">
                      <div className="flex min-h-5 items-center justify-between gap-2">
                        <FieldLabel>Account</FieldLabel>
                      </div>
                      <Select
                        items={accountItems}
                        value={accountId || null}
                        disabled={accounts.length === 0}
                        onValueChange={handleAccountChange}
                      >
                        <SelectTrigger aria-label="Account">
                          <SelectValue
                            className="truncate text-left"
                            placeholder={accounts.length === 0 ? 'No accounts' : 'Select account'}
                          />
                        </SelectTrigger>
                        <SelectContent>
                          {accounts.map((acc) => (
                            <SelectItem key={acc.id} value={acc.id}>
                              {acc.name}
                              {!acc.canWrite ? ' (Read-Only / No Write)' : ''}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FieldRoot>

                    <FieldRoot className="flex flex-col gap-1.5">
                      <div className="flex min-h-5 items-center justify-between gap-2">
                        <FieldLabel>Sandbox VM</FieldLabel>
                        {resolvedPortsCount !== undefined && (
                          <Badge
                            variant={quotaReached ? 'danger' : 'neutral'}
                            className="px-1.5 py-0 font-mono text-[10px] tabular-nums"
                          >
                            {resolvedPortsCount} / 16 ports
                          </Badge>
                        )}
                      </div>
                      <Select
                        items={vmItems}
                        value={machineId || null}
                        disabled={accountVMs.length === 0}
                        onValueChange={(val) => setMachineId(val ?? '')}
                      >
                        <SelectTrigger aria-label="Sandbox VM">
                          <SelectValue
                            className="truncate text-left"
                            placeholder={accountVMs.length === 0 ? 'No VMs in account' : 'Select sandbox'}
                          />
                        </SelectTrigger>
                        <SelectContent>
                          {accountVMs.map((vm) => (
                            <SelectItem key={vm.id} value={vm.id}>
                              {vm.name} ({vm.state}) · {vm.portsCount}/16
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FieldRoot>
                  </div>
                )}

                {quotaReached && (
                  <Alert variant="destructive" title="Port quota reached">
                    Maximum quota of 16 exposed ports reached on this sandbox. Unpublish a port first.
                  </Alert>
                )}

                {resolvedMachineState && resolvedMachineState !== 'running' && (
                  <Alert variant="info" title="Sandbox is currently offline">
                    This sandbox is currently{' '}
                    <code className="font-mono font-semibold">{resolvedMachineState}</code>. Publishing succeeds now,
                    but the endpoint will return HTTP <code className="font-mono">503</code> until the VM is running.
                  </Alert>
                )}

                <LayerDialog.Separator className="my-0.5" />

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <FieldRoot
                    invalid={!isEdit && Boolean(portValidation.error)}
                    className="flex flex-col gap-1.5"
                  >
                    <div className="flex min-h-5 items-center justify-between gap-2">
                      <FieldLabel className="whitespace-nowrap">Port</FieldLabel>
                      {!isEdit && (
                        <div className="flex items-center gap-1">
                          {PORT_PRESETS.map((preset) => {
                            const activePreset = portInput.trim() === String(preset);
                            return (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => setPortInput(String(preset))}
                                className={cn(
                                  'inline-flex h-5 cursor-pointer items-center rounded px-1.5 font-mono text-[10px] font-medium leading-none transition-colors outline-none focus-visible:ring-[1.5px] focus-visible:ring-ring/50',
                                  activePreset
                                    ? 'bg-accent text-foreground ring-1 ring-input'
                                    : 'bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground',
                                )}
                              >
                                {preset}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    <Input
                      type="number"
                      min={1024}
                      max={65535}
                      disabled={isEdit}
                      value={portInput}
                      onChange={(e) => setPortInput(e.target.value)}
                      placeholder="3000"
                      aria-invalid={!isEdit && Boolean(portValidation.error)}
                      className="font-mono"
                    />
                    {!isEdit && portValidation.error ? (
                      <FieldError match={true}>{portValidation.error}</FieldError>
                    ) : (
                      <FieldDescription>1024–65535 · Reserved: 5901 (Desktop), 6768 (Orca)</FieldDescription>
                    )}
                  </FieldRoot>

                  <FieldRoot className="flex flex-col gap-1.5">
                    <div className="flex min-h-5 items-center gap-1">
                      <FieldLabel>
                        Name <span className="font-normal text-muted-foreground">(optional)</span>
                      </FieldLabel>
                    </div>
                    <Input
                      type="text"
                      maxLength={100}
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      placeholder="e.g. web, api, vite"
                    />
                    <FieldDescription>Helpful service label in Ports table.</FieldDescription>
                  </FieldRoot>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <span id={protocolLabelId} className="text-sm leading-none font-medium text-foreground">
                      Protocol
                    </span>
                    <div
                      role="group"
                      aria-labelledby={protocolLabelId}
                      className="grid grid-cols-2 gap-1 rounded-lg bg-accent p-1 ring-1 ring-border"
                    >
                      {(['http', 'tcp'] as const).map((proto) => {
                        const selected = protocol === proto;
                        return (
                          <button
                            key={proto}
                            type="button"
                            disabled={isEdit}
                            aria-pressed={selected}
                            onClick={() => handleProtocolChange(proto)}
                            className={cn(
                              'inline-flex h-7 cursor-pointer items-center justify-center rounded-md px-2.5 text-xs font-medium uppercase transition-colors outline-none focus-visible:ring-[1.5px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50',
                              selected
                                ? 'bg-card text-foreground shadow-xs ring-1 ring-input'
                                : 'text-muted-foreground hover:text-foreground',
                            )}
                          >
                            {proto}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {isEdit
                        ? 'Immutable after creation (unpublish first to switch).'
                        : protocol === 'tcp'
                          ? 'TCP routes TLS via SNI on paid plans (Public only).'
                          : 'HTTPS subdomain routing via InstaBox ingress.'}
                    </p>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span id={accessLabelId} className="text-sm leading-none font-medium text-foreground">
                      Access Mode
                    </span>
                    <div
                      role="group"
                      aria-labelledby={accessLabelId}
                      className="grid grid-cols-2 gap-1 rounded-lg bg-accent p-1 ring-1 ring-border"
                    >
                      <button
                        type="button"
                        aria-pressed={access === 'public'}
                        onClick={() => setAccess('public')}
                        className={cn(
                          'inline-flex h-7 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors outline-none focus-visible:ring-[1.5px] focus-visible:ring-ring/50 [&_svg]:size-3.5',
                          access === 'public'
                            ? 'bg-card text-foreground shadow-xs ring-1 ring-input'
                            : 'text-muted-foreground hover:text-foreground',
                        )}
                      >
                        <GlobeIcon aria-hidden />
                        <span>Public</span>
                      </button>
                      <button
                        type="button"
                        disabled={protocol === 'tcp'}
                        aria-pressed={access === 'private'}
                        title={protocol === 'tcp' ? 'TCP ports do not support private token access' : undefined}
                        onClick={() => setAccess('private')}
                        className={cn(
                          'inline-flex h-7 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors outline-none focus-visible:ring-[1.5px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-3.5',
                          access === 'private'
                            ? 'bg-card text-foreground shadow-xs ring-1 ring-input'
                            : 'text-muted-foreground hover:text-foreground',
                        )}
                      >
                        <LockIcon aria-hidden />
                        <span>Private</span>
                      </button>
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {protocol === 'tcp'
                        ? 'Locked to Public for TCP TLS SNI endpoints.'
                        : access === 'private'
                          ? 'Issues one-time ?_token & Bearer secret.'
                          : 'Accessible without a port token.'}
                    </p>
                  </div>
                </div>

                {existingMatch && protocolConflict && (
                  <Alert variant="destructive" title="Protocol conflict (409)">
                    Port <code className="font-mono font-semibold">:{existingMatch.port}</code> is already published on{' '}
                    <code className="font-mono font-semibold">{resolvedMachineName}</code> as{' '}
                    <code className="font-mono font-semibold uppercase">{existingMatch.protocol}</code>. Unpublish it
                    first to switch protocol (prevents 409 Conflict).
                  </Alert>
                )}

                {existingMatch && !protocolConflict && (
                  <Alert variant="warning" title="Port already published">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <span>
                        Port <code className="font-mono font-semibold">:{existingMatch.port}</code> is already published
                        on <code className="font-mono font-semibold">{resolvedMachineName}</code>. Submitting will
                        update its name/access.
                      </span>
                      {onSwitchToEdit && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="xs"
                          className="shrink-0 self-start sm:self-center"
                          onClick={() => onSwitchToEdit(existingMatch)}
                        >
                          Switch to Edit
                        </Button>
                      )}
                    </div>
                  </Alert>
                )}

                {accessChanged && (
                  <Alert variant="warning" title="Access mode change">
                    Changing access mode from <code className="font-mono font-semibold">{editingPort?.access}</code>{' '}
                    to <code className="font-mono font-semibold">{access}</code> will update ingress authorization and
                    may interrupt active connections.
                  </Alert>
                )}

                {submitError && <Alert variant="destructive">{submitError}</Alert>}
              </form>
          )}
        </LayerDialog.Body>

        {revealedPort ? (
          <LayerDialog.Actions dismissLabel="Close">
            <LayerDialog.Action onClick={handleClose}>
              I&apos;ve Saved the Credentials
            </LayerDialog.Action>
          </LayerDialog.Actions>
        ) : (
          <LayerDialog.Actions dismissLabel="Cancel">
            <LayerDialog.Action
              type="submit"
              form="publish-port-form"
              variant="primary"
              loading={submitting}
              disabled={submitDisabled}
            >
              {isEdit ? 'Save Changes' : 'Publish Port'}
            </LayerDialog.Action>
          </LayerDialog.Actions>
        )}
      </LayerDialog.Content>
    </LayerDialog.Root>
  );
}
