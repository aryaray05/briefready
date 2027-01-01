'use client';

import { useState } from 'react';
import { Check, Copy, History, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ScopeFollowupReport, ScopeVersionSnapshot } from '@/lib/scope-guard';
import { copyTextToClipboard } from '@/lib/utils';

interface ScopeGuardPanelProps {
  versions: ScopeVersionSnapshot[];
  onMarkAsAgreed: () => void;
  onCheckFollowup: (text: string) => Promise<ScopeFollowupReport>;
  onApprove: (report: ScopeFollowupReport) => void;
}

const CATEGORY_STYLE: Record<string, string> = {
  New: 'border-good/40 bg-good/10 text-[#6ee7b7]',
  Changed: 'border-accent/40 bg-accent/10 text-accent',
  Contradicts: 'border-warn/40 bg-warn/10 text-[#fcd34d]',
};

export function ScopeGuardPanel({ versions, onMarkAsAgreed, onCheckFollowup, onApprove }: ScopeGuardPanelProps) {
  const [followupText, setFollowupText] = useState('');
  const [report, setReport] = useState<ScopeFollowupReport | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [copyState, setCopyState] = useState('');
  const [selectedVersion, setSelectedVersion] = useState(versions.at(-1)?.version ?? 1);
  const agreed = versions.some((version) => version.version === 1);
  const hasVersionTwo = versions.some((version) => version.version === 2);
  const viewedVersion = versions.find((version) => version.version === selectedVersion) ?? versions[0];

  const checkFollowup = async () => {
    if (!followupText.trim()) return;
    setChecking(true);
    setError('');
    setReport(null);
    try {
      setReport(await onCheckFollowup(followupText.trim()));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not check that follow-up. Please try again.');
    } finally {
      setChecking(false);
    }
  };

  const copyDraft = async () => {
    if (!report) return;
    try {
      await copyTextToClipboard(report.changeRequestDraft);
      setCopyState('Copied');
    } catch {
      setCopyState('Select and copy the message below.');
    }
  };

  const shareText = report?.changeRequestDraft ?? '';
  const shareSubject = encodeURIComponent('BriefReady scope change request');
  const shareBody = encodeURIComponent(shareText);

  return (
    <section className="mt-6 rounded-2xl border border-edge bg-card/80 p-4 sm:p-5" aria-labelledby="scope-guard-heading" data-testid="scope-guard">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 rounded-xl border border-accent/30 bg-accent/10 p-2 text-accent" aria-hidden="true">
          <ShieldCheck className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="scope-guard-heading" className="text-base font-bold text-paper">Scope Guard</h2>
          <p className="mt-1 text-xs leading-5 text-muted">Save the agreed brief, then check a client follow-up before changing version 2. Nothing changes until you approve it.</p>
        </div>
      </div>

      {!agreed ? (
        <div className="mt-4 rounded-xl border border-edge bg-panel/60 p-3.5">
          <p className="text-sm font-semibold text-paper">No agreed version saved yet.</p>
          <p className="mt-1 text-xs leading-5 text-muted">This records the current brief as version 1 so new requests can be compared with it.</p>
          <Button type="button" className="mt-3 w-full sm:w-auto" onClick={onMarkAsAgreed} data-testid="mark-as-agreed">
            <Check className="h-4 w-4" aria-hidden="true" /> Mark as agreed
          </Button>
        </div>
      ) : (
        <>
          <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.9fr)]">
            <div className="rounded-xl border border-edge bg-panel/60 p-3.5">
              <label htmlFor="scope-followup-input" className="text-sm font-semibold text-paper">Check a follow-up</label>
              <p className="mt-1 text-xs leading-5 text-muted">Paste the new client message. New, changed and conflicting details get listed with their quotes.</p>
              <textarea
                id="scope-followup-input"
                value={followupText}
                onChange={(event) => { setFollowupText(event.target.value); setReport(null); setError(''); }}
                maxLength={8000}
                rows={4}
                data-testid="scope-followup-input"
                className="mt-3 min-h-28 w-full resize-y rounded-xl border border-edge bg-card px-3 py-2.5 text-sm leading-6 text-paper outline-none placeholder:text-muted/60 focus:border-accent/70 focus:ring-2 focus:ring-accent/25"
                placeholder="Can you also add a blog and deliver one week earlier?"
              />
              <Button type="button" variant="secondary" className="mt-2 w-full sm:w-auto" onClick={() => void checkFollowup()} disabled={checking || !followupText.trim() || hasVersionTwo} data-testid="check-followup">
                {checking ? 'Checking follow-up…' : 'Check a follow-up'}
              </Button>
              {hasVersionTwo && <p className="mt-2 text-xs text-muted">Version 2 is saved. Start a new brief to compare another change.</p>}
              {error && <p role="alert" className="mt-2 text-xs text-[#fda4af]">{error}</p>}
            </div>

            <div className="rounded-xl border border-edge bg-panel/60 p-3.5" aria-label="Saved brief versions">
              <div className="flex items-center gap-2 text-sm font-semibold text-paper">
                <History className="h-4 w-4 text-accent" aria-hidden="true" /> Version history
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {versions.map((version) => (
                  <Button key={version.version} type="button" variant={selectedVersion === version.version ? 'primary' : 'secondary'} size="sm" onClick={() => setSelectedVersion(version.version)} data-testid={`view-version-${version.version}`}>
                    View version {version.version}{version.version === 1 ? ' · agreed' : ''}
                  </Button>
                ))}
              </div>
              {viewedVersion && (
                <div className="mt-3 border-t border-edge/70 pt-3" data-testid={`version-snapshot-${viewedVersion.version}`}>
                  <p className="text-xs text-muted">Saved {new Date(viewedVersion.createdAt).toLocaleString()}</p>
                  <ul className="mt-2 space-y-1.5">
                    {viewedVersion.fields.map((field) => (
                      <li key={field.key} className="grid grid-cols-[5.2rem_minmax(0,1fr)] gap-2 text-xs leading-5">
                        <span className="font-medium text-muted">{field.label}</span>
                        <span className="min-w-0 break-words text-paper/90"><span className="text-muted">{field.state} · </span>{field.value}</span>
                      </li>
                    ))}
                  </ul>
                  {viewedVersion.changeLog.length > 0 && (
                    <div className="mt-3 border-t border-edge/70 pt-3">
                      <h3 className="text-xs font-semibold text-paper">Approved changes</h3>
                      <ul className="mt-2 space-y-2">
                        {viewedVersion.changeLog.map((change, index) => (
                          <li key={`${change.fieldKey}-${index}`} className="rounded-lg border border-edge/70 bg-card px-2.5 py-2 text-xs leading-5">
                            <span className="font-semibold text-paper">{change.fieldLabel}: </span><span className="text-muted">{change.before} → {change.after}</span>
                            <span className="mt-1 block text-muted">“{change.quote}”</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {report && (
            <div className="mt-4 rounded-xl border border-accent/25 bg-accent/[0.04] p-3.5 sm:p-4" data-testid="scope-followup-report">
              <h3 className="text-sm font-semibold text-paper">Follow-up review</h3>
              {report.noChangesDetected && <p className="mt-2 text-sm text-muted" data-testid="scope-no-change">No scope change detected in this message.</p>}
              {report.items.length > 0 && (
                <ul className="mt-3 space-y-2" data-testid="scope-change-list">
                  {report.items.map((item, index) => (
                    <li key={`${item.fieldKey}-${item.category}-${index}`} className="rounded-lg border border-edge bg-card px-3 py-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${CATEGORY_STYLE[item.category]}`}>{item.category}</span>
                        <span className="text-xs font-semibold text-paper">{item.fieldLabel}</span>
                        {item.state === 'unclear' && <span className="rounded-full border border-warn/35 px-2 py-0.5 text-[10px] font-semibold text-[#fcd34d]">Unclear</span>}
                      </div>
                      <blockquote className="mt-2 border-l-2 border-accent/40 pl-2.5 text-sm leading-6 text-paper/90">“{item.quote}”</blockquote>
                      {item.value !== 'To be confirmed' && <p className="mt-1 text-xs text-muted">Proposed detail: <span className="font-medium text-paper/90">{item.value}</span></p>}
                      <p className="mt-1 text-xs leading-5 text-muted">{item.reason}</p>
                    </li>
                  ))}
                </ul>
              )}

              {report.needsReview.length > 0 && (
                <section className="mt-3 rounded-lg border border-warn/35 bg-warn/[0.06] p-3" aria-labelledby="scope-review-heading" data-testid="scope-needs-review">
                  <h4 id="scope-review-heading" className="text-xs font-bold uppercase tracking-wide text-[#fcd34d]">Needs your review</h4>
                  <p className="mt-1 text-xs leading-5 text-muted">Edit the follow-up and check it again before approval so every sentence is accounted for.</p>
                  <ul className="mt-2 space-y-1.5">
                    {report.needsReview.map((line, index) => <li key={`${index}-${line}`} className="text-sm leading-5 text-paper/90">“{line}”</li>)}
                  </ul>
                </section>
              )}

              {(report.impact.budget || report.impact.deadline || report.impact.features) && (
                <div className="mt-3 flex flex-wrap gap-2" aria-label="Potential scope effects">
                  {report.impact.features && <span className="rounded-full border border-edge bg-card px-2.5 py-1 text-xs text-muted">Features may affect price</span>}
                  {report.impact.budget && <span className="rounded-full border border-edge bg-card px-2.5 py-1 text-xs text-muted">Re-check the budget</span>}
                  {report.impact.deadline && <span className="rounded-full border border-edge bg-card px-2.5 py-1 text-xs text-muted">Confirm delivery date</span>}
                </div>
              )}

              <div className="mt-4 rounded-xl border border-edge bg-card p-3">
                <label htmlFor="scope-change-request" className="text-xs font-semibold text-paper">Change-request draft</label>
                <textarea id="scope-change-request" readOnly value={report.changeRequestDraft} rows={5} data-testid="scope-change-request" className="mt-2 min-h-28 w-full resize-y rounded-lg border border-edge bg-panel px-3 py-2 text-sm leading-6 text-paper/90" />
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="secondary" onClick={() => void copyDraft()} data-testid="scope-copy-draft"><Copy className="h-3.5 w-3.5" aria-hidden="true" /> Copy</Button>
                  <a className="inline-flex min-h-9 items-center rounded-xl border border-edge px-3 text-xs font-semibold text-paper hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" href={`https://wa.me/?text=${shareBody}`} target="_blank" rel="noreferrer" data-testid="scope-whatsapp">WhatsApp</a>
                  <a className="inline-flex min-h-9 items-center rounded-xl border border-edge px-3 text-xs font-semibold text-paper hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" href={`mailto:?subject=${shareSubject}&body=${shareBody}`} data-testid="scope-email">Email</a>
                </div>
                {copyState && <p role="status" className="mt-2 text-xs text-muted">{copyState}</p>}
              </div>

              {hasVersionTwo ? (
                <p role="status" className="mt-3 text-sm font-medium text-good">Approved and saved as version 2. Version 1 is still available above.</p>
              ) : (
                <Button type="button" className="mt-3 w-full sm:w-auto" onClick={() => onApprove(report)} disabled={report.items.length === 0 || report.needsReview.length > 0} data-testid="approve-followup">
                  Approve and save version 2
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
