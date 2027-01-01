'use client';

import { useState, type FormEvent } from 'react';
import { ClipboardPaste, Copy, History, Link2, Mail, MessageCircle, Plus, Trash2, Undo2 } from 'lucide-react';
import { AutoGrowTextarea } from '@/components/ui/auto-grow-textarea';
import { Button, buttonVariants } from '@/components/ui/button';
import { PriorityBadge } from '@/components/ui/state-badge';
import type { ChangeLogEntry, QuestionItem } from '@/lib/types';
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
  onAskClient: () => string | null;
  onCopyClientLink: (link: string) => void;
  onOpenReplyLink: (link: string) => string | null;
  historyEnabled: boolean;
  changeLog: ChangeLogEntry[];
  clientNotes: string[];
  onHistoryEnabledChange: (enabled: boolean) => void;
}

export function QuestionsTab({
  items,
  onChange,
  onCopy,
  onAskClient,
  onCopyClientLink,
  onOpenReplyLink,
  historyEnabled,
  changeLog,
  clientNotes,
  onHistoryEnabledChange,
}: QuestionsTabProps) {
  const [newQuestion, setNewQuestion] = useState('');
  const [clientLink, setClientLink] = useState<string | null>(null);
  const [replyLinkInput, setReplyLinkInput] = useState('');
  const [replyLinkError, setReplyLinkError] = useState('');
  // Share links always reflect the current list: top three questions after any edits or removals.
  const canShare = items.length > 0;
  const whatsAppUrl = buildWhatsAppShareUrl(items);
  const emailUrl = buildEmailShareUrl(items);
  const handleAskClient = () => {
    const link = onAskClient();
    if (link) setClientLink(link);
  };
  const askClientText = clientLink ? `Please review these project details in BriefReady: ${clientLink}` : '';
  const clientWhatsAppUrl = `https://wa.me/?text=${encodeURIComponent(askClientText)}`;
  const clientEmailUrl = `mailto:?subject=${encodeURIComponent('Please review the project details')}&body=${encodeURIComponent(askClientText)}`;
  const handleReplyLink = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const error = onOpenReplyLink(replyLinkInput);
    setReplyLinkError(error ?? '');
    if (!error) setReplyLinkInput('');
  };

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
          <Button variant="primary" size="sm" onClick={handleAskClient} data-testid="ask-client">
            <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
            Ask the client
          </Button>
        </div>
      </div>

      {clientLink && (
        <section className="mt-4 rounded-2xl border border-accent/35 bg-card p-4" aria-labelledby="client-link-heading">
          <h4 id="client-link-heading" className="text-sm font-semibold text-paper">Client review link</h4>
          <p className="mt-1 text-xs leading-5 text-muted">This link contains the open questions and confirmed lines shown in this review.</p>
          <label htmlFor="client-review-link" className="sr-only">Client review link</label>
          <input
            id="client-review-link"
            readOnly
            value={clientLink}
            onFocus={(event) => event.currentTarget.select()}
            data-testid="client-review-link"
            className="mt-2 h-11 w-full rounded-xl border border-edge bg-panel px-3 text-xs text-paper outline-none focus:border-accent/70"
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => onCopyClientLink(clientLink)} data-testid="copy-client-link">
              <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Copy link
            </Button>
            <a href={clientWhatsAppUrl} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" /> WhatsApp
            </a>
            <a href={clientEmailUrl} className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
              <Mail className="h-3.5 w-3.5" aria-hidden="true" /> Email
            </a>
          </div>
        </section>
      )}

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

      <form onSubmit={handleReplyLink} className="mt-6 rounded-2xl border border-edge bg-card p-4" aria-label="Review client reply link">
        <label htmlFor="reply-link-input" className="text-sm font-semibold text-paper">Paste a client reply link</label>
        <p className="mt-1 text-xs leading-5 text-muted">Open a reply link from your client to review each answer beside its current value.</p>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input
            id="reply-link-input"
            type="text"
            value={replyLinkInput}
            onChange={(event) => { setReplyLinkInput(event.target.value); setReplyLinkError(''); }}
            placeholder="https://…/#briefready=…"
            data-testid="reply-link-input"
            className="h-11 min-w-0 flex-1 rounded-xl border border-edge bg-panel px-3 text-sm text-paper outline-none placeholder:text-muted/60 focus:border-accent/70 focus:ring-2 focus:ring-accent/25"
          />
          <Button type="submit" variant="secondary" disabled={!replyLinkInput.trim()} data-testid="open-reply-link">
            <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" /> Review reply
          </Button>
        </div>
        {replyLinkError && <p role="alert" className="mt-2 text-xs text-[#fda4af]">{replyLinkError}</p>}
      </form>

      <section className="mt-6 rounded-2xl border border-edge bg-card p-4" aria-labelledby="history-toggle-heading">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h4 id="history-toggle-heading" className="flex items-center gap-2 text-sm font-semibold text-paper">
              <History className="h-4 w-4 text-accent" aria-hidden="true" /> Change history
            </h4>
            <p className="mt-1 text-xs leading-5 text-muted">When on, changes record who changed a field and when. History is saved only in this browser.</p>
          </div>
          <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm text-paper">
            <input
              type="checkbox"
              checked={historyEnabled}
              onChange={(event) => onHistoryEnabledChange(event.target.checked)}
              data-testid="history-toggle"
              className="h-4 w-4 accent-[#5eead4]"
            />
            Keep history
          </label>
        </div>
        {historyEnabled && (
          <ol className="mt-3 space-y-2" data-testid="change-history">
            {changeLog.length === 0 && <li className="text-xs text-muted">No changes recorded yet.</li>}
            {changeLog.slice().reverse().map((entry) => (
              <li key={entry.id} className="rounded-lg border border-edge/80 bg-panel/60 px-3 py-2 text-xs">
                <span className="font-semibold text-paper">{entry.actor === 'client' ? 'Client' : 'You'}</span>
                <span className="text-muted"> changed {entry.fieldLabel}: </span>
                <span className="text-muted">{entry.from || '—'} → {entry.to || '—'}</span>
                <time className="mt-1 block text-[10px] text-muted/80" dateTime={entry.at}>{new Date(entry.at).toLocaleString()}</time>
              </li>
            ))}
          </ol>
        )}
        {clientNotes.length > 0 && (
          <div className="mt-4 border-t border-edge pt-3">
            <h5 className="text-xs font-semibold uppercase tracking-wide text-muted">Accepted answers to custom questions</h5>
            <ul className="mt-2 space-y-2">
              {clientNotes.map((note, index) => <li key={`${index}-${note}`} className="rounded-lg border border-edge/80 bg-panel/60 px-3 py-2 text-sm text-paper">{note}</li>)}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
