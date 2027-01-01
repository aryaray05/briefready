'use client';

import { useState, type FormEvent } from 'react';
import { Check, Copy, Mail, MessageCircle, Send } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { AutoGrowTextarea } from '@/components/ui/auto-grow-textarea';
import {
  encodeClientLink,
  type ClientReplyPayload,
  type ClientRequestPayload,
} from '@/lib/client-clarification';
import type { FieldKey } from '@/lib/types';
import { copyTextToClipboard, cn } from '@/lib/utils';

const CURRENCIES = [
  { code: 'INR', symbol: '₹', label: 'INR ₹' },
  { code: 'USD', symbol: '$', label: 'USD $' },
  { code: 'GBP', symbol: '£', label: 'GBP £' },
  { code: 'EUR', symbol: '€', label: 'EUR €' },
  { code: 'CAD', symbol: 'CA$', label: 'CAD CA$' },
  { code: 'AUD', symbol: 'A$', label: 'AUD A$' },
];

function currencySymbol(code: string): string {
  return CURRENCIES.find((currency) => currency.code === code)?.symbol ?? '₹';
}

function shareHref(kind: 'whatsapp' | 'email', replyUrl: string): string {
  const message = `I’ve answered your BriefReady questions: ${replyUrl}`;
  return kind === 'whatsapp'
    ? `https://wa.me/?text=${encodeURIComponent(message)}`
    : `mailto:?subject=${encodeURIComponent('BriefReady client answers')}&body=${encodeURIComponent(message)}`;
}

export function ClientClarificationPage({ request }: { request: ClientRequestPayload }) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [currencies, setCurrencies] = useState<Record<string, string>>({});
  const [wrongLines, setWrongLines] = useState<Record<string, boolean>>({});
  const [corrections, setCorrections] = useState<Record<string, string>>({});
  const [replyUrl, setReplyUrl] = useState<string | null>(null);
  const [status, setStatus] = useState('');

  const answerValue = (id: string, fieldKey: FieldKey | null) => {
    const value = answers[id]?.trim() ?? '';
    return fieldKey === 'budget' && value ? `${currencySymbol(currencies[id] ?? 'INR')}${value}` : value;
  };

  const handleSend = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const reply: ClientReplyPayload = {
      version: 1,
      type: 'reply',
      id: request.id,
      answers: request.questions.flatMap((question) => {
        const answer = answerValue(question.id, question.fieldKey);
        return answer
          ? [{
              id: `answer-${question.id}`,
              questionId: question.id,
              fieldKey: question.fieldKey,
              fieldLabel: question.fieldLabel,
              currentValue: question.currentValue,
              answer,
            }]
          : [];
      }),
      corrections: request.confirmedLines.flatMap((line) => {
        if (!wrongLines[line.fieldKey]) return [];
        const correctedValue = answerValue(`correction-${line.fieldKey}`, line.fieldKey);
        return correctedValue
          ? [{
              id: `correction-${line.fieldKey}`,
              fieldKey: line.fieldKey,
              fieldLabel: line.fieldLabel,
              currentValue: line.value,
              correctedValue,
            }]
          : [];
      }),
    };

    try {
      const hash = encodeClientLink(reply);
      setReplyUrl(`${window.location.origin}${window.location.pathname}${window.location.search}${hash}`);
      setStatus('Your reply link is ready to send back.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not create a reply link. Please shorten your answers.');
    }
  };

  const handleCopy = async () => {
    if (!replyUrl) return;
    try {
      await copyTextToClipboard(replyUrl);
      setStatus('Reply link copied. Send it back to your freelancer.');
    } catch {
      setStatus('Could not copy the link. Select it and copy it manually.');
    }
  };

  const renderAnswer = (id: string, fieldKey: FieldKey | null, label: string) => {
    if (fieldKey === 'deadline') {
      return (
        <input
          type="date"
          value={answers[id] ?? ''}
          onChange={(event) => setAnswers((current) => ({ ...current, [id]: event.target.value }))}
          aria-label={`${label} answer`}
          data-testid={`client-answer-${id}`}
          className="h-11 w-full rounded-xl border border-edge bg-panel px-3 text-sm text-paper outline-none focus:border-accent/70 focus:ring-2 focus:ring-accent/25"
        />
      );
    }
    if (fieldKey === 'budget') {
      return (
        <div className="flex flex-col gap-2 sm:flex-row">
          <label className="sr-only" htmlFor={`currency-${id}`}>{label} currency</label>
          <select
            id={`currency-${id}`}
            value={currencies[id] ?? 'INR'}
            onChange={(event) => setCurrencies((current) => ({ ...current, [id]: event.target.value }))}
            data-testid={`client-currency-${id}`}
            className="h-11 rounded-xl border border-edge bg-panel px-3 text-sm text-paper outline-none focus:border-accent/70 focus:ring-2 focus:ring-accent/25"
          >
            {CURRENCIES.map((currency) => <option key={currency.code} value={currency.code}>{currency.label}</option>)}
          </select>
          <label className="sr-only" htmlFor={`answer-${id}`}>{label} amount</label>
          <input
            id={`answer-${id}`}
            type="text"
            inputMode="decimal"
            maxLength={300}
            value={answers[id] ?? ''}
            onChange={(event) => setAnswers((current) => ({ ...current, [id]: event.target.value }))}
            placeholder="Amount or ‘not sure yet’"
            data-testid={`client-answer-${id}`}
            className="h-11 min-w-0 flex-1 rounded-xl border border-edge bg-panel px-3 text-sm text-paper outline-none placeholder:text-muted/60 focus:border-accent/70 focus:ring-2 focus:ring-accent/25"
          />
        </div>
      );
    }
    return (
      <AutoGrowTextarea
        value={answers[id] ?? ''}
        onChange={(event) => setAnswers((current) => ({ ...current, [id]: event.target.value }))}
        minRows={2}
        maxHeight={180}
        maxLength={500}
        aria-label={`${label} answer`}
        data-testid={`client-answer-${id}`}
        placeholder="Type your answer…"
        className="w-full rounded-xl border border-edge bg-panel px-3 py-2.5 text-sm leading-6 text-paper outline-none placeholder:text-muted/60 focus:border-accent/70 focus:ring-2 focus:ring-accent/25"
      />
    );
  };

  const hasAnswer = request.questions.some((question) => answerValue(question.id, question.fieldKey)) ||
    request.confirmedLines.some((line) => wrongLines[line.fieldKey] && answerValue(`correction-${line.fieldKey}`, line.fieldKey));

  return (
    <main className="mx-auto min-h-screen w-full max-w-3xl px-4 pb-16 pt-6 sm:px-6 sm:pt-10" data-testid="client-clarification-page">
      <header className="mb-8 border-b border-edge pb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">BriefReady · Client review</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-paper sm:text-3xl">Check these project details</h1>
        <p className="mt-2 text-sm leading-6 text-muted">Answer what you can. Your freelancer will review each answer before changing the brief.</p>
      </header>

      <form onSubmit={handleSend} className="space-y-7">
        {request.questions.length > 0 && (
          <section aria-labelledby="client-questions-heading">
            <h2 id="client-questions-heading" className="text-lg font-semibold text-paper">Questions from your freelancer</h2>
            <div className="mt-3 space-y-3">
              {request.questions.map((question, index) => (
                <article key={question.id} className="rounded-2xl border border-edge bg-card p-4 sm:p-5">
                  <p className="text-xs font-semibold text-accent">{question.fieldLabel} · Question {index + 1}</p>
                  <p className="mt-1 text-sm leading-6 text-paper">{question.question}</p>
                  {question.currentValue && question.currentValue !== 'To be confirmed' && (
                    <p className="mt-2 text-xs text-muted">Current value: <span className="text-paper/85">{question.currentValue}</span></p>
                  )}
                  <div className="mt-3">{renderAnswer(question.id, question.fieldKey, question.fieldLabel)}</div>
                </article>
              ))}
            </div>
          </section>
        )}

        {request.confirmedLines.length > 0 && (
          <section aria-labelledby="client-confirmed-heading">
            <h2 id="client-confirmed-heading" className="text-lg font-semibold text-paper">Already agreed</h2>
            <p className="mt-1 text-sm text-muted">Mark a line if it is wrong, then write the correction.</p>
            <div className="mt-3 space-y-3">
              {request.confirmedLines.map((line) => (
                <article key={line.fieldKey} className="rounded-2xl border border-edge bg-card p-4 sm:p-5">
                  <p className="text-xs font-semibold text-accent">{line.fieldLabel}</p>
                  <p className="mt-1 text-sm leading-6 text-paper">{line.value}</p>
                  <label className="mt-3 flex min-h-10 cursor-pointer items-center gap-2 text-sm text-muted">
                    <input
                      type="checkbox"
                      checked={Boolean(wrongLines[line.fieldKey])}
                      onChange={(event) => setWrongLines((current) => ({ ...current, [line.fieldKey]: event.target.checked }))}
                      data-testid={`client-line-wrong-${line.fieldKey}`}
                      className="h-4 w-4 accent-[#5eead4]"
                    />
                    This line is wrong
                  </label>
                  {wrongLines[line.fieldKey] && <div className="mt-2">{renderAnswer(`correction-${line.fieldKey}`, line.fieldKey, `${line.fieldLabel} correction`)}</div>}
                </article>
              ))}
            </div>
          </section>
        )}

        {request.questions.length === 0 && request.confirmedLines.length === 0 && (
          <p className="rounded-2xl border border-edge bg-card p-4 text-sm text-muted">There are no questions or confirmed lines in this link.</p>
        )}

        <Button type="submit" variant="primary" disabled={!hasAnswer} data-testid="client-send-answers">
          <Send className="h-4 w-4" aria-hidden="true" />
          Send answers
        </Button>
      </form>

      {replyUrl && (
        <section className="mt-6 rounded-2xl border border-accent/35 bg-card p-4 sm:p-5" aria-labelledby="reply-link-heading">
          <h2 id="reply-link-heading" className="text-base font-semibold text-paper">Send this reply link back</h2>
          <p className="mt-1 text-sm text-muted">Your answers stay in this link until your freelancer reviews them.</p>
          <label htmlFor="client-reply-link" className="sr-only">Client reply link</label>
          <input
            id="client-reply-link"
            readOnly
            value={replyUrl}
            onFocus={(event) => event.currentTarget.select()}
            data-testid="client-reply-link"
            className="mt-3 h-11 w-full rounded-xl border border-edge bg-panel px-3 text-xs text-paper outline-none focus:border-accent/70"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => void handleCopy()} data-testid="copy-client-reply-link">
              <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Copy reply link
            </Button>
            <a href={shareHref('whatsapp', replyUrl)} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" /> WhatsApp
            </a>
            <a href={shareHref('email', replyUrl)} className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
              <Mail className="h-3.5 w-3.5" aria-hidden="true" /> Email
            </a>
          </div>
        </section>
      )}

      <p role="status" aria-live="polite" data-testid="client-status" className={cn('mt-4 min-h-6 text-sm', status ? 'text-muted' : 'sr-only')}>
        {status ? <><Check className="mr-1 inline h-4 w-4 text-good" aria-hidden="true" />{status}</> : 'No reply link created yet.'}
      </p>
    </main>
  );
}
