'use client';

import { useState, type FormEvent } from 'react';
import { Copy, Mail, MessageCircle, Plus, Trash2, Undo2 } from 'lucide-react';
import { AutoGrowTextarea } from '@/components/ui/auto-grow-textarea';
import { Button, buttonVariants } from '@/components/ui/button';
import { PriorityBadge } from '@/components/ui/state-badge';
import type { QuestionItem } from '@/lib/types';
import {
  SHARE_QUESTION_LIMIT,
  buildEmailShareUrl,
  buildWhatsAppShareUrl,
  makeId,
} from '@/lib/workspace';
import { cn } from '@/lib/utils';

interface QuestionsTabProps {
  items: QuestionItem[];
  onChange: (items: QuestionItem[]) => void;
  onCopy: () => void;
}

export function QuestionsTab({ items, onChange, onCopy }: QuestionsTabProps) {
  const [newQuestion, setNewQuestion] = useState('');
  // Share links always reflect the current list: top three questions after any edits or removals.
  const canShare = items.length > 0;
  const whatsAppUrl = buildWhatsAppShareUrl(items);
  const emailUrl = buildEmailShareUrl(items);

  const handleText = (id: string, text: string) => {
    onChange(
      items.map((item) =>
        item.id === id
          ? { ...item, text, edited: !item.custom && text.trim() !== item.originalText.trim() }
          : item
      )
    );
  };

  const handleRemove = (id: string) => {
    onChange(items.filter((item) => item.id !== id));
  };

  const handleReset = (id: string) => {
    onChange(
      items.map((item) =>
        item.id === id && !item.custom ? { ...item, text: item.originalText, edited: false } : item
      )
    );
  };

  const handleAdd = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = newQuestion.trim();
    if (!text) return;
    const clean = text.slice(0, 400);
    onChange([
      ...items,
      {
        id: makeId('q'),
        fieldKey: null,
        fieldLabel: 'Custom question',
        text: clean,
        originalText: clean,
        edited: false,
        custom: true,
        score: 0,
        impact: 'Added by you',
        priority: 'low',
      },
    ]);
    setNewQuestion('');
  };

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-paper">Client questions</h3>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted">
            Ordered by impact: gaps that block scoping or pricing come first. Edit any question, remove it, or add
            your own. Send on WhatsApp or email shares the top {SHARE_QUESTION_LIMIT} questions with a short
            greeting.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canShare ? (
            <>
              <a
                href={whatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="share-whatsapp"
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Send on WhatsApp
              </a>
              <a href={emailUrl} data-testid="share-email" className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                Send email
              </a>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled
                data-testid="share-whatsapp"
                title="No open questions to send"
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Send on WhatsApp
              </button>
              <button
                type="button"
                disabled
                data-testid="share-email"
                title="No open questions to send"
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                Send email
              </button>
            </>
          )}
          <Button variant="secondary" size="sm" onClick={onCopy} data-testid="copy-questions">
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            Copy questions
          </Button>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-edge bg-card/60 px-5 py-8 text-center">
          <p className="text-sm font-medium text-paper">No open questions.</p>
          <p className="mt-1 text-sm text-muted">
            Every field has direct evidence in the request. You can still add your own question below.
          </p>
        </div>
      ) : (
        <ol className="mt-4 space-y-3" aria-label="Ranked client questions">
          {items.map((question, index) => {
            const isTop = index < 3;
            return (
              <li
                key={question.id}
                data-testid={`question-${question.id}`}
                className={cn(
                  'rounded-2xl border p-4',
                  isTop ? 'border-accent/35 bg-card' : 'border-edge bg-card/70'
                )}
              >
                <div className="flex items-start gap-3">
                  <span
                    className={cn(
                      'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                      isTop
                        ? 'bg-accent text-ink'
                        : 'border border-edge bg-white/5 text-muted'
                    )}
                    aria-hidden="true"
                  >
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-xs font-semibold text-paper/85">{question.fieldLabel}</span>
                      {!question.custom && <PriorityBadge priority={question.priority} />}
                      {isTop && (
                        <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-accent">
                          Ask first
                        </span>
                      )}
                      {question.custom && (
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                          Added by you
                        </span>
                      )}
                      {question.edited && (
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-accent">
                          Edited by you
                        </span>
                      )}
                    </div>
                    <AutoGrowTextarea
                      value={question.text}
                      onChange={(event) => handleText(question.id, event.target.value)}
                      minRows={2}
                      maxHeight={200}
                      maxLength={400}
                      aria-label={`Question ${index + 1} (${question.fieldLabel})`}
                      data-testid={`question-text-${question.id}`}
                      className="mt-2 w-full rounded-xl border border-edge bg-panel px-3 py-2 text-sm leading-6 text-paper outline-none transition-colors focus:border-accent/70 focus:ring-2 focus:ring-accent/25"
                    />
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 pl-10">
                  <span className="text-[11px] text-muted">{question.impact}</span>
                  <div className="flex items-center gap-1">
                    {question.edited && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleReset(question.id)}
                        data-testid={`reset-question-${question.id}`}
                      >
                        <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Reset
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRemove(question.id)}
                      aria-label={`Remove question: ${question.text}`}
                      data-testid={`remove-question-${question.id}`}
                      className="hover:text-[#fda4af]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Remove
                    </Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <form onSubmit={handleAdd} className="mt-4 flex flex-col gap-2 sm:flex-row">
        <label htmlFor="new-question" className="sr-only">
          Add your own question
        </label>
        <input
          id="new-question"
          value={newQuestion}
          onChange={(event) => setNewQuestion(event.target.value)}
          maxLength={400}
          placeholder="Add your own question…"
          data-testid="question-new"
          className="h-11 min-w-0 flex-1 rounded-xl border border-edge bg-panel px-3.5 text-sm text-paper outline-none transition-colors placeholder:text-muted/50 focus:border-accent/70 focus:ring-2 focus:ring-accent/25"
        />
        <Button type="submit" variant="secondary" disabled={!newQuestion.trim()} data-testid="question-add">
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add question
        </Button>
      </form>
    </div>
  );
}
