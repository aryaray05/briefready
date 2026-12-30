import { AlertTriangle, CheckCircle2, CircleDashed } from 'lucide-react';
import type { EvidenceState, FieldState, QuestionPriority } from '@/lib/types';
import { STATE_LABEL } from '@/lib/workspace';
import { cn } from '@/lib/utils';

const TONE: Record<FieldState, string> = {
  confirmed: 'border-good/30 bg-good/10 text-[#6ee7b7]',
  unclear: 'border-warn/30 bg-warn/10 text-[#fcd34d]',
  missing: 'border-bad/30 bg-bad/10 text-[#fda4af]',
};

export const STATE_DOT: Record<FieldState, string> = {
  confirmed: 'bg-good',
  unclear: 'bg-warn',
  missing: 'bg-bad',
};

export function StateBadge({
  state,
  size = 'md',
  className,
}: {
  state: FieldState;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const Icon = state === 'confirmed' ? CheckCircle2 : state === 'unclear' ? AlertTriangle : CircleDashed;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border font-semibold',
        size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs',
        TONE[state],
        className
      )}
    >
      <Icon className={size === 'sm' ? 'h-3 w-3' : 'h-3.5 w-3.5'} aria-hidden="true" />
      {STATE_LABEL[state]}
    </span>
  );
}

export function EvidenceStateChip({ state }: { state: EvidenceState }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
        TONE[state]
      )}
    >
      {STATE_LABEL[state]}
    </span>
  );
}

const PRIORITY_TONE: Record<QuestionPriority, string> = {
  high: 'border-accent/40 bg-accent/10 text-accent',
  medium: 'border-edge bg-white/5 text-paper/85',
  low: 'border-edge bg-transparent text-muted',
};

const PRIORITY_TEXT: Record<QuestionPriority, string> = {
  high: 'High impact',
  medium: 'Medium impact',
  low: 'Low impact',
};

export function PriorityBadge({ priority }: { priority: QuestionPriority }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
        PRIORITY_TONE[priority]
      )}
    >
      {PRIORITY_TEXT[priority]}
    </span>
  );
}
