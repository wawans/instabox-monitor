import {
  LightningIcon,
  PlayIcon,
  SlidersHorizontalIcon,
} from '@phosphor-icons/react';
import type * as React from 'react';
import { Alert } from '@/components/ui/alert';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { Field, FieldLabel, FieldRoot } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { LayerCard } from '@/components/ui/layer-card';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';

export interface CommandPreset {
  label: string;
  cmd: string;
  env: string;
}

export const QUICK_PRESETS: readonly CommandPreset[] = [
  { label: 'apt update', cmd: 'sudo apt update -y', env: 'DEBIAN_FRONTEND=noninteractive' },
  {
    label: 'apt upgrade',
    cmd: 'sudo apt update -y && sudo apt upgrade -y',
    env: 'DEBIAN_FRONTEND=noninteractive',
  },
  { label: 'df -h', cmd: 'df -h', env: '' },
  { label: 'free -m', cmd: 'free -m', env: '' },
  { label: 'uptime', cmd: 'uptime', env: '' },
];

export interface SelectedTargetsSummary {
  total: number;
  running: number;
  wakeable: number;
  unavailable: number;
}

export interface CommandComposerProps {
  containerRef?: React.Ref<HTMLDivElement>;
  cmd: string;
  onCmdChange: (value: string) => void;
  cwd: string;
  onCwdChange: (value: string) => void;
  timeoutSeconds: number;
  onTimeoutSecondsChange: (value: number) => void;
  wakeBeforeRun: boolean;
  onWakeBeforeRunChange: (value: boolean) => void;
  showAdvanced: boolean;
  onShowAdvancedChange: (open: boolean) => void;
  envsText: string;
  onEnvsTextChange: (value: string) => void;
  stdinText: string;
  onStdinTextChange: (value: string) => void;
  reRunNotice: string | null;
  onDismissReRunNotice: () => void;
  composerError: string;
  selectedCount: number;
  selectedSummary: SelectedTargetsSummary;
  submitting: boolean;
  onSubmit: () => void;
}

export function CommandComposer({
  containerRef,
  cmd,
  onCmdChange,
  cwd,
  onCwdChange,
  timeoutSeconds,
  onTimeoutSecondsChange,
  wakeBeforeRun,
  onWakeBeforeRunChange,
  showAdvanced,
  onShowAdvancedChange,
  envsText,
  onEnvsTextChange,
  stdinText,
  onStdinTextChange,
  reRunNotice,
  onDismissReRunNotice,
  composerError,
  selectedCount,
  selectedSummary,
  submitting,
  onSubmit,
}: CommandComposerProps) {
  const handleSelectPreset = (preset: CommandPreset) => {
    onCmdChange(preset.cmd);
    if (preset.env && !envsText.includes(preset.env)) {
      onShowAdvancedChange(true);
      onEnvsTextChange(envsText.trim() ? `${envsText.trim()}\n${preset.env}` : preset.env);
    }
  };

  const handleAppendDebianFrontend = () => {
    if (envsText.includes('DEBIAN_FRONTEND=noninteractive')) return;
    onEnvsTextChange(
      envsText.trim()
        ? `${envsText.trim()}\nDEBIAN_FRONTEND=noninteractive`
        : 'DEBIAN_FRONTEND=noninteractive',
    );
  };

  return (
    <LayerCard ref={containerRef} className="h-full">
      <LayerCard.Secondary className="flex-wrap justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">
          Command Composer
        </h2>
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Quick command presets">
          {QUICK_PRESETS.map((preset) => (
            <Button
              key={preset.label}
              variant="secondary"
              size="xs"
              className="font-mono"
              onClick={() => handleSelectPreset(preset)}
            >
              {preset.label}
            </Button>
          ))}
        </div>
      </LayerCard.Secondary>

      <LayerCard.Primary className="flex-1 gap-3.5">
        <Field
          label={
            <span>
              Shell Command (<code className="font-mono text-xs">bash -lc</code> as{' '}
              <code className="font-mono text-xs">dev</code>)
            </span>
          }
        >
          <Textarea
            size="sm"
            rows={4}
            value={cmd}
            onChange={(e) => onCmdChange(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                onSubmit();
              }
            }}
            placeholder="sudo apt update -y"
            className="font-mono text-xs"
          />
        </Field>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Working Directory" required={false}>
            <Input
              size="sm"
              type="text"
              value={cwd}
              onChange={(e) => onCwdChange(e.target.value)}
              placeholder="/data/home"
              className="font-mono"
            />
          </Field>

          <Field label="Timeout (seconds, max 600)">
            <Input
              size="sm"
              type="number"
              min={1}
              max={600}
              value={timeoutSeconds}
              onChange={(e) =>
                onTimeoutSecondsChange(Math.max(1, Math.min(600, Number(e.target.value) || 120)))
              }
              className="font-mono tabular-nums"
            />
          </Field>
        </div>

        <Collapsible open={showAdvanced} onOpenChange={onShowAdvancedChange}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Field
              controlFirst
              className="items-center"
              label={
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
                  <LightningIcon className="size-3.5 text-success-tint-foreground" aria-hidden />
                  Wake &amp; Run stopped/suspended VMs
                </span>
              }
            >
              <Switch
                size="sm"
                checked={wakeBeforeRun}
                onCheckedChange={(checked) => onWakeBeforeRunChange(checked)}
              />
            </Field>

            <CollapsibleTrigger className="cursor-pointer rounded-md px-1.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground">
              <SlidersHorizontalIcon className="size-3.5" aria-hidden />
              Advanced (envs &amp; stdin)
            </CollapsibleTrigger>
          </div>

          <CollapsibleContent>
            <div className="mt-2.5 space-y-3 rounded-lg bg-elevated p-3 ring-1 ring-border">
              <Banner variant="alert" size="sm">
                Zero-Leak: Environment variable values and stdin are never persisted to SQLite history.
              </Banner>

              <FieldRoot className="flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <FieldLabel className="text-xs">
                    Environment Variables (KEY=VALUE per line)
                  </FieldLabel>
                  <Button
                    variant="ghost"
                    size="xs"
                    className="font-mono text-[11px] text-primary"
                    onClick={handleAppendDebianFrontend}
                  >
                    + DEBIAN_FRONTEND=noninteractive
                  </Button>
                </div>
                <Textarea
                  size="sm"
                  rows={2}
                  value={envsText}
                  onChange={(e) => onEnvsTextChange(e.target.value)}
                  placeholder="DEBIAN_FRONTEND=noninteractive"
                  className="font-mono text-xs"
                />
              </FieldRoot>

              <Field label="Stdin (UTF-8)" required={false}>
                <Textarea
                  size="sm"
                  rows={2}
                  value={stdinText}
                  onChange={(e) => onStdinTextChange(e.target.value)}
                  placeholder="Optional text piped to command stdin..."
                  className="font-mono text-xs"
                />
              </Field>
            </div>
          </CollapsibleContent>
        </Collapsible>

        {reRunNotice && (
          <Banner
            variant="default"
            size="sm"
            action={
              <Banner.Action variant="ghost" onClick={onDismissReRunNotice}>
                Dismiss
              </Banner.Action>
            }
          >
            {reRunNotice}
          </Banner>
        )}

        {composerError && <Alert variant="destructive">{composerError}</Alert>}

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="text-xs text-muted-foreground">
            {selectedSummary.total === 0 ? (
              <span>No VMs selected</span>
            ) : (
              <span>
                <strong className="font-semibold text-foreground tabular-nums">
                  {selectedSummary.total}
                </strong>{' '}
                selected ({selectedSummary.running} running
                {selectedSummary.wakeable > 0 &&
                  `, ${selectedSummary.wakeable} ${wakeBeforeRun ? 'will wake' : 'stopped/suspended -> skip'}`}
                {selectedSummary.unavailable > 0 && `, ${selectedSummary.unavailable} unavailable`})
              </span>
            )}
          </div>

          <Button
            variant="primary"
            size="sm"
            loading={submitting}
            disabled={!cmd.trim() || selectedCount === 0}
            icon={<PlayIcon aria-hidden />}
            onClick={onSubmit}
            title="Run command (Ctrl+Enter / Cmd+Enter)"
          >
            Run on {selectedCount} VM{selectedCount === 1 ? '' : 's'}
          </Button>
        </div>
      </LayerCard.Primary>
    </LayerCard>
  );
}
