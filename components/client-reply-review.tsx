'use client';

import { Check, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StateBadge } from '@/components/ui/state-badge';
import type { ClientReplyReviewItem } from '@/lib/client-clarification';

export type ClientReplyDecision = 'accepted' | 'rejected';

interface ClientReplyReviewProps {
  items: ClientReplyReviewItem[];
  decisions: Record<string, ClientReplyDecision>;
  onAccept: (item: ClientReplyReviewItem) => void;
  onReject: (item: ClientReplyReviewItem) => void;
}

export function ClientReplyReview({ items, decisions, onAccept, onReject }: ClientReplyReviewProps) {
  if (items.length === 0) return null;

  return (
    <section className="mt-6 rounded-2xl border border-accent/35 bg-card p-4 sm:p-5" aria-labelledby="client-reply-review-heading" data-testid="client-reply-review">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">Client reply link</p>
        <h3 id="client-reply-review-heading" className="mt-1 text-lg font-semibold text-paper">Review each answer</h3>
        <p className="mt-1 text-sm leading-6 text-muted">The rules checked each reply. Accept or reject each change before it updates your brief.</p>
      </div>

      <ol className="mt-4 space-y-3">
        {items.map((item) => {
          const decision = decisions[item.id];
          return (
            <li key={item.id} data-testid={`client-reply-item-${item.id}`} className="rounded-xl border border-edge bg-panel/70 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-paper">{item.fieldLabel}</span>
                <StateBadge state={item.state} size="sm" />
                <span className="rounded-full border border-accent/40 bg-accent/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent">Client reply</span>
                {item.kind === 'correction' && <span className="text-xs text-muted">Correction to a confirmed line</span>}
                {item.kind === 'note' && <span className="text-xs text-muted">Custom question</span>}
              </div>

              <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                <div className="rounded-lg border border-edge/80 bg-card/70 p-3">
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">Current value</dt>
                  <dd className="mt-1 break-words text-paper">{item.currentValue || 'No current value'}</dd>
                </div>
                <div className="rounded-lg border border-accent/25 bg-accent/[0.04] p-3">
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-accent">Client reply</dt>
                  <dd className="mt-1 break-words text-paper">“{item.answer}”</dd>
                </div>
              </dl>
              <p className="mt-2 text-xs leading-5 text-muted">{item.reason}</p>

              {decision ? (
                <p role="status" data-testid={`client-reply-decision-${item.id}`} className="mt-3 text-xs font-semibold text-muted">
                  {decision === 'accepted' ? 'Accepted into the brief.' : 'Rejected. The brief was not changed.'}
                </p>
              ) : (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button type="button" variant="secondary" size="sm" onClick={() => onAccept(item)} data-testid={`accept-client-reply-${item.id}`}>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" /> Accept
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => onReject(item)} data-testid={`reject-client-reply-${item.id}`}>
                    <X className="h-3.5 w-3.5" aria-hidden="true" /> Reject
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
