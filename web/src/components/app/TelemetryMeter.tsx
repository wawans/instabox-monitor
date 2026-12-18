import { Meter } from '@/components/ui/meter';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

export function TelemetryMeter({
  label,
  pct,
  tone = 'primary',
  detail,
}: {
  label: string;
  pct: number;
  tone?: 'primary' | 'success' | 'info';
  detail?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0));
  const variant = clamped >= 90 ? 'destructive' : clamped >= 80 ? 'warning' : tone;

  const content = (
    <div className="flex items-center gap-2 font-mono text-xs">
      <span className="w-7 shrink-0 text-[11px] text-muted-foreground">{label}</span>
      <Meter
        value={clamped}
        min={0}
        max={100}
        variant={variant}
        aria-label={`${label} ${Math.round(clamped)}%`}
        className="flex-1 [&_[data-slot=meter-track]]:h-1.5"
      />
      <span className="w-9 shrink-0 text-right text-[11px] text-foreground tabular-nums">
        {Math.round(clamped)}%
      </span>
    </div>
  );

  if (!detail) return content;

  return (
    <Tooltip>
      <TooltipTrigger render={<div className="w-full" />}>{content}</TooltipTrigger>
      <TooltipContent>{detail}</TooltipContent>
    </Tooltip>
  );
}
