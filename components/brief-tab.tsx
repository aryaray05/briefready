'use client';

import { useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  MessageCircleQuestion,
  MousePointerClick,
  PencilLine,
  Undo2,
} from 'lucide-react';
import { AutoGrowTextarea } from '@/components/ui/auto-grow-textarea';
import { Button } from '@/components/ui/button';
import { EvidenceStateChip, StateBadge } from '@/components/ui/state-badge';
import type { Evidence, FieldKey, FieldState } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
  PRIORITY_LABEL,
  STATE_LABEL,
  draftValueOf,
  explainField,
  groupFields,
  isFieldEdited,
  type EditableField,
} from '@/lib/workspace';

interface BriefTabProps {
  fields: EditableField[];
  activeKey: string | null;
  onShowEvidence: (evidence: Evidence) => void;
  onValueChange: (key: FieldKey, value: string) => void;
  onDraftChange: (key: FieldKey, draft: string) => void;
  onConfirm: (key: FieldKey) => void;
  onStateChange: (key: FieldKey, state: FieldState) => void;
  onReset: (key: FieldKey) => void;
  onCopy: () => void;
}

const FIELD_STATES: FieldState[] = ['confirmed', 'unclear', 'missing'];

const STATE_BUTTON_ACTIVE: Record<FieldState, string> = {
  confirmed: 'border-good/50 bg-good/15 text-[#6ee7b7]',
  unclear: 'border-warn/50 bg-warn/15 text-[#fcd34d]',
  missing: 'border-bad/50 bg-bad/15 text-[#fda4af]',
};

const EMPTY_GROUP_NOTE: Record<FieldState, string> = {
  confirmed: 'No confirmed requirements yet.',
  unclear: 'No unclear wording — nothing needs clarifying.',
  missing: 'No missing decisions — every field has an answer.',
};

export function BriefTab({
  fields,
  activeKey,
  onShowEvidence,
  onValueChange,
  onDraftChange,
  onConfirm,
  onStateChange,
  onReset,
  onCopy,
}: BriefTabProps) {
  const [openKeys, setOpenKeys] = useState<Set<FieldKey>>(() => new Set());
  const editedCount = fields.filter(isFieldEdited).length;
  const groups = groupFields(fields);

  const toggle = (key: FieldKey) => {
    setOpenKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const renderField = (field: EditableField) => {
    const edited = isFieldEdited(field);
    const changedByClient = field.changedBy === 'client';
    const unresolved = field.state !== 'confirmed';
    const noEvidence = field.evidence.length === 0;
    const whyId = `why-${field.key}`;
    const draft = unresolved ? draftValueOf(field) : '';
    const open = openKeys.has(field.key);
    const summaryValue = unresolved
      ? 'To be confirmed'
      : field.value.replace(/\s+/g, ' ').trim() || 'To be confirmed';

    return (
      <article
        key={field.key}
        data-testid={`field-${field.key}`}
        aria-labelledby={`field-title-${field.key}`}
        className={cn(
          'rounded-2xl border bg-card transition-colors',
          edited ? 'border-accent/40' : 'border-edge'
        )}
      >
        {/* Compact row: name, value, label. Opens to reason, quotes and label buttons. */}
        <h5 id={`field-title-${field.key}`} className="m-0">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={`details-${field.key}`}
            data-testid={`toggle-${field.key}`}
            onClick={() => toggle(field.key)}
            className="flex w-full items-start gap-3 rounded-2xl px-4 py-3 text-left transition-colors hover:bg-white/[0.025] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:px-5"
          >
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-sm font-semibold text-paper">{field.label}</span>
                {edited && (
                  <span
                    data-testid={`edited-${field.key}`}
                    className="inline-flex items-center gap-1 rounded-full border border-accent/40 bg-accent/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent"
                  >
                    <PencilLine className="h-3 w-3" aria-hidden="true" />
                    {changedByClient ? 'Changed by client' : 'Edited by you'}
                  </span>
                )}
              </span>
              <span
                data-testid={`summary-value-${field.key}`}
                className={cn(
                  'mt-0.5 block truncate text-sm',
                  unresolved ? 'italic text-muted' : 'font-medium text-paper/90'
                )}
              >
                {summaryValue}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-2">
              <StateBadge state={field.state} size="sm" />
              <ChevronDown
                className={cn('h-4 w-4 text-muted transition-transform', open && 'rotate-180')}
                aria-hidden="true"
              />
            </span>
          </button>
        </h5>

        <div
          id={`details-${field.key}`}
          hidden={!open}
          className="border-t border-edge/70 px-4 pb-4 pt-3.5 sm:px-5"
        >
          <p className="text-xs text-muted">{field.hint}</p>

          <div className="mt-3">
            {unresolved ? (
              <>
                <div
                  data-testid={`value-${field.key}`}
                  className="flex items-center rounded-xl border border-dashed border-edge bg-panel/50 px-3.5 py-2.5 text-[15px] italic text-muted"
                >
                  To be confirmed
                </div>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <label htmlFor={`draft-${field.key}`} className="sr-only">
                    {field.label} — value to confirm
                  </label>
                  <input
                    id={`draft-${field.key}`}
                    type="text"
                    value={draft}
                    onChange={(event) => onDraftChange(field.key, event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && draft.trim()) {
                        event.preventDefault();
                        onConfirm(field.key);
                      }
                    }}
                    maxLength={300}
                    autoComplete="off"
                    placeholder="Type the agreed fact…"
                    data-testid={`draft-${field.key}`}
                    className="h-10 min-w-0 flex-1 rounded-xl border border-edge bg-panel px-3.5 text-sm text-paper outline-none transition-colors placeholder:text-muted/50 focus:border-accent/70 focus:ring-2 focus:ring-accent/25"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={!draft.trim()}
                    onClick={() => onConfirm(field.key)}
                    data-testid={`confirm-${field.key}`}
                    className="shrink-0"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Confirm
                  </Button>
                </div>
                <p className="mt-1.5 text-xs leading-5 text-muted">
                  Type the agreed fact and press <span className="font-medium text-paper/85">Confirm</span> to mark
                  this Confirmed. The label stays {STATE_LABEL[field.state]} until you confirm.
                </p>
              </>
            ) : (
              <>
                <AutoGrowTextarea
                  value={field.value}
                  onChange={(event) => onValueChange(field.key, event.target.value)}
                  minRows={2}
                  maxHeight={220}
                  spellCheck
                  placeholder="Type the agreed fact…"
                  aria-label={`${field.label} value`}
                  aria-describedby={whyId}
                  data-testid={`value-${field.key}`}
                  className="w-full rounded-xl border border-edge bg-panel px-3.5 py-2.5 text-[15px] leading-6 text-paper outline-none transition-colors placeholder:text-muted/50 focus:border-accent/70 focus:ring-2 focus:ring-accent/25"
                />
                {field.value.trim().length === 0 && (
                  <p className="mt-1.5 text-xs text-[#fcd34d]">
                    This field is marked Confirmed but has no value yet — type what was agreed.
                  </p>
                )}
              </>
            )}
          </div>

          <p id={whyId} data-testid={whyId} className="mt-3 text-sm leading-6 text-muted">
            <span className="font-medium text-paper/85">Why: </span>
            {explainField(field)}
          </p>

          {field.questionRank > 0 && (
            <p className="mt-1.5 flex items-start gap-1.5 text-xs leading-5 text-muted">
              <MessageCircleQuestion className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
              <span>
                Raised as question #{field.questionRank} ·{' '}
                <span className="text-paper/80">{PRIORITY_LABEL[field.questionPriority]}</span> ({field.impact})
              </span>
            </p>
          )}

          {/* Label override */}
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <span className="mr-1 text-xs text-muted" id={`mark-as-${field.key}`}>
              Mark as
            </span>
            <div
              role="group"
              aria-labelledby={`mark-as-${field.key}`}
              className="flex flex-wrap items-center gap-1.5"
            >
              {FIELD_STATES.map((state) => {
                const selected = field.state === state;
                return (
                  <button
                    key={state}
                    type="button"
                    aria-pressed={selected}
                    data-testid={`state-${field.key}-${state}`}
                    onClick={() => onStateChange(field.key, state)}
                    className={cn(
                      'rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-card',
                      selected
                        ? STATE_BUTTON_ACTIVE[state]
                        : 'border-edge bg-transparent text-muted hover:border-muted/50 hover:text-paper'
                    )}
                  >
                    {STATE_LABEL[state]}
                  </button>
                );
              })}
            </div>
            {edited && (
              <button
                type="button"
                onClick={() => onReset(field.key)}
                data-testid={`reset-${field.key}`}
                className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-muted transition-colors hover:bg-white/5 hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                Reset to analysis
              </button>
            )}
          </div>

          {/* Evidence */}
          <div className="mt-3.5 border-t border-edge/70 pt-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              Evidence and client replies
            </p>

            {noEvidence ? (
              <p className="mt-2 text-sm italic leading-6 text-muted">
                Not mentioned in the request — left as Missing rather than guessed.
              </p>
            ) : (
              <>
                <ul className="mt-2 space-y-2">
                  {field.evidence.map((ev) => {
                    const isActive = ev.source !== 'client' && activeKey === ev.id;
                    const cardContent = (
                      <>
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <EvidenceStateChip state={ev.state} />
                          <span className="text-sm font-medium leading-6 text-paper">
                            &ldquo;{ev.quote}&rdquo;
                          </span>
                          {ev.sourceName && (
                            <span className="basis-full text-[10px] font-semibold uppercase tracking-wide text-muted">
                              Source: {ev.sourceName}{ev.location ? ` · ${ev.location}` : ''}
                            </span>
                          )}
                          {ev.source === 'ai' && (
                            <span className="rounded-full border border-accent/40 bg-accent/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent">
                              AI quote · verified
                            </span>
                          )}
                          {ev.source === 'client' && (
                            <span className="rounded-full border border-good/40 bg-good/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#6ee7b7]">
                              Client reply
                            </span>
                          )}
                        </span>
                        <span className="mt-1 block text-xs leading-5 text-muted">{ev.reason}</span>
                        {ev.source !== 'client' && ev.sentence.trim() !== ev.quote.trim() && (
                          <span className="mt-1 block text-xs leading-5 text-muted/80">
                            In context: &ldquo;{ev.sentence}&rdquo;
                          </span>
                        )}
                      </>
                    );
                    return (
                      <li key={ev.id}>
                        {ev.source === 'client' ? (
                          <div data-testid={`evidence-${ev.id}`} className="w-full rounded-xl border border-edge/80 bg-panel/60 px-3 py-2.5 text-left">
                            {cardContent}
                          </div>
                        ) : (
                          <button
                            type="button"
                            aria-pressed={isActive}
                            data-testid={`evidence-${ev.id}`}
                            onClick={() => onShowEvidence(ev)}
                            className={cn(
                              'w-full rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                              isActive
                                ? 'border-accent/60 bg-accent/10'
                                : 'border-edge/80 bg-panel/60 hover:border-accent/40 hover:bg-panel'
                            )}
                          >
                            {cardContent}
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
                <p className="mt-2 flex items-center gap-1.5 text-[11px] text-muted">
                  <MousePointerClick className="h-3 w-3" aria-hidden="true" />
                  Select a quote to highlight it in the original request.
                </p>
              </>
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-paper">Draft brief</h3>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted">
            Select a row to see its reason, quotes and label buttons. Edit any value, override any label, or click a
            quote to see it in the original request.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={onCopy} data-testid="copy-brief">
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          Copy brief
        </Button>
      </div>

      {editedCount > 0 && (
        <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 px-2.5 py-1 text-xs font-medium text-accent">
          <PencilLine className="h-3 w-3" aria-hidden="true" />
          {editedCount} field{editedCount === 1 ? '' : 's'} edited by you
        </p>
      )}

      <div className="mt-5 space-y-8">
        {groups.map((group) => (
          <section
            key={group.state}
            data-testid={`group-${group.state}`}
            aria-labelledby={`group-title-${group.state}`}
          >
            <div className="flex flex-wrap items-center gap-2 border-b border-edge/70 pb-2">
              <h4 id={`group-title-${group.state}`} className="text-sm font-semibold tracking-tight text-paper">
                {group.title}
              </h4>
              <span className="rounded-full border border-edge bg-white/5 px-2 py-0.5 text-[10px] font-bold tabular-nums text-muted">
                {group.fields.length}
              </span>
            </div>
            {group.fields.length === 0 ? (
              <p className="mt-3 rounded-2xl border border-dashed border-edge bg-card/50 px-4 py-4 text-sm italic text-muted">
                {EMPTY_GROUP_NOTE[group.state]}
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">{group.fields.map((field) => renderField(field))}</div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
