'use client';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export const adminStepDialogClass =
  'min-w-0 max-w-md w-[calc(100%-1.25rem)] max-h-[min(90dvh,90%)] overflow-x-hidden overflow-y-auto overscroll-contain p-4 gap-3 sm:p-6 max-sm:rounded-2xl max-sm:top-1/2 max-sm:-translate-y-1/2';

/** Burgundy outline for the field the current step is asking the user to fill. */
export const adminStepFieldClass =
  'border-[#8B2323] ring-2 ring-[#8B2323] ring-offset-2 ring-offset-background focus-visible:ring-[#8B2323]';

export function AdminStepHeader({
  title,
  stepIndex,
  stepCount,
  hint,
}: {
  title: string;
  stepIndex: number;
  stepCount: number;
  hint?: string;
}) {
  return (
    <div className="space-y-1 pr-8 text-left">
      <h2 className="text-lg font-semibold leading-snug">{title}</h2>
      <p className="text-xs text-muted-foreground">
        Step {stepIndex + 1}
        {stepCount > 1 ? ` of ${stepCount}` : ''}
        {hint ? ` · ${hint}` : ''}
      </p>
    </div>
  );
}

export function AdminStepOption({
  selected,
  title,
  description,
  onClick,
  disabled,
}: {
  selected: boolean;
  title: string;
  description?: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'w-full min-w-0 overflow-hidden rounded-xl border border-border bg-card p-3 text-left transition-colors disabled:opacity-60',
        selected
          ? 'border-[#8B2323]/50 bg-[#FBE8E8]/50'
          : 'hover:bg-muted/40'
      )}
    >
      <span className="block break-words text-sm font-medium leading-snug">{title}</span>
      {description ? (
        <span className="mt-0.5 block break-words text-[11px] leading-snug text-muted-foreground">{description}</span>
      ) : null}
    </button>
  );
}

export function AdminStepFooter({
  stepIndex,
  isLast,
  ready,
  busy,
  onBack,
  onNext,
  lastLabel,
  busyLabel = 'Saving...',
}: {
  stepIndex: number;
  isLast: boolean;
  ready: boolean;
  busy?: boolean;
  onBack: () => void;
  onNext: () => void;
  lastLabel: string;
  busyLabel?: string;
}) {
  return (
    <div className="mt-1 flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-between">
      {stepIndex > 0 && (
        <Button
          type="button"
          variant="outline"
          className="h-11 w-full sm:h-10 sm:w-auto"
          onClick={onBack}
          disabled={busy}
        >
          Back
        </Button>
      )}
      <Button
        type="button"
        className="h-11 w-full sm:h-10 sm:w-auto"
        onClick={onNext}
        disabled={!ready || busy}
      >
        {busy ? busyLabel : isLast ? lastLabel : 'Continue'}
      </Button>
    </div>
  );
}
