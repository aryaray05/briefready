'use client';

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Info,
  ListChecks,
  MessageCircleQuestion,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { BriefTab } from '@/components/brief-tab';
import { ChecklistTab } from '@/components/checklist-tab';
import { ClientReplyReview, type ClientReplyDecision } from '@/components/client-reply-review';
import { ScopeGuardPanel } from '@/components/scope-guard-panel';
import { QuestionsTab } from '@/components/questions-tab';
import { SourcePanel, type ActiveRange } from '@/components/source-panel';
import { STATE_DOT } from '@/components/ui/state-badge';
import type {
  AnalysisResult,
  ChangeLogEntry,
  ChecklistItem,
  Evidence,
  FieldKey,
  FieldState,
  QuestionItem,
} from '@/lib/types';
import type { ClientReplyReviewItem } from '@/lib/client-clarification';
import type { ScopeFollowupReport, ScopeVersionSnapshot } from '@/lib/scope-guard';
import { cn } from '@/lib/utils';
import {
  STATE_LABEL,
  countStates,
  quoteVerdict,
  type CopyKind,
  type EditableField,
} from '@/lib/workspace';

interface ReviewWorkspaceProps {
  result: AnalysisResult;
  fields: EditableField[];
  checklist: ChecklistItem[];
  questions: QuestionItem[];
  onFieldValueChange: (key: FieldKey, value: string) => void;
  onFieldDraftChange: (key: FieldKey, draft: string) => void;
  onFieldConfirm: (key: FieldKey) => void;
  onFieldStateChange: (key: FieldKey, state: FieldState) => void;
  onFieldReset: (key: FieldKey) => void;
  onChecklistChange: (items: ChecklistItem[]) => void;
  onQuestionsChange: (items: QuestionItem[]) => void;
  onCopy: (kind: CopyKind) => void;
  initialTab?: TabKey;
  onAskClient: () => string | null;
  onCopyClientLink: (link: string) => void;
  onOpenReplyLink: (link: string) => string | null;
  historyEnabled: boolean;
  changeLog: ChangeLogEntry[];
  clientNotes: string[];
  onHistoryEnabledChange: (enabled: boolean) => void;
  clientReplyItems: ClientReplyReviewItem[];
  replyDecisions: Record<string, ClientReplyDecision>;
  replyLoading: boolean;
  replyError: string | null;
  onAcceptClientReply: (item: ClientReplyReviewItem) => void;
  onRejectClientReply: (item: ClientReplyReviewItem) => void;
  scopeVersions: ScopeVersionSnapshot[];
  onMarkAsAgreed: () => void;
  onCheckFollowup: (text: string) => Promise<ScopeFollowupReport>;
  onApproveFollowup: (report: ScopeFollowupReport) => void;
}

type TabKey = 'brief' | 'checklist' | 'questions';
const TAB_ORDER: TabKey[] = ['brief', 'checklist', 'questions'];

export function ReviewWorkspace({
  result,
  fields,
  checklist,
  questions,
  onFieldValueChange,
  onFieldDraftChange,
  onFieldConfirm,
  onFieldStateChange,
  onFieldReset,
  onChecklistChange,
  onQuestionsChange,
  onCopy,
  initialTab = 'brief',
  onAskClient,
  onCopyClientLink,
  onOpenReplyLink,
  historyEnabled,
  changeLog,
  clientNotes,
  onHistoryEnabledChange,
  clientReplyItems,
  replyDecisions,
  replyLoading,
  replyError,
  onAcceptClientReply,
  onRejectClientReply,
  scopeVersions,
  onMarkAsAgreed,
  onCheckFollowup,
  onApproveFollowup,
}: ReviewWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);
  const [activeRange, setActiveRange] = useState<ActiveRange | null>(null);
  // On phones the original request starts collapsed and opens when a quote is tapped.
  const [sourceOpen, setSourceOpen] = useState(false);
  const sourceRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  const counts = countStates(fields);
  const verdict = quoteVerdict(fields);
  const doneCount = checklist.filter((item) => item.checked).length;

  const tabs: { key: TabKey; label: string; icon: typeof FileText; pill: string }[] = [
    { key: 'brief', label: 'Brief', icon: FileText, pill: String(fields.length) },
    { key: 'checklist', label: 'Checklist', icon: ListChecks, pill: `${doneCount}/${checklist.length}` },
    { key: 'questions', label: 'Questions', icon: MessageCircleQuestion, pill: String(questions.length) },
  ];

  const showEvidence = useCallback((evidence: Evidence) => {
    setActiveRange({ key: evidence.id, start: evidence.start, end: evidence.end });
    setSourceOpen(true);
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches) {
      window.requestAnimationFrame(() => {
        sourceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }, []);

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    let next = index;
    if (event.key === 'ArrowRight') next = (index + 1) % TAB_ORDER.length;
    if (event.key === 'ArrowLeft') next = (index - 1 + TAB_ORDER.length) % TAB_ORDER.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = TAB_ORDER.length - 1;
    const nextKey = TAB_ORDER[next];
    setActiveTab(nextKey);
    document.getElementById(`tab-${nextKey}`)?.focus();
  };

  return (
    <main
      data-testid="review-workspace"
      className="mx-auto w-full max-w-[88rem] px-4 pb-20 pt-6 sm:px-6 sm:pt-8"
    >
      <section aria-label="Analysis summary" className="animate-fade-in">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent">Review workspace</p>
            <h1
              ref={headingRef}
              tabIndex={-1}
              className="mt-1.5 text-2xl font-bold tracking-tight text-paper outline-none sm:text-3xl"
            >
              Your draft brief is ready to check.
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted">
              Every line below shows its source. Click a quote to highlight it in the request, override any label,
              then copy what you need.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2" aria-label="Field label counts">
            {(['confirmed', 'unclear', 'missing'] as FieldState[]).map((state) => (
              <span
                key={state}
                data-testid={`count-${state}`}
                className="inline-flex items-center gap-2 rounded-xl border border-edge bg-card px-3 py-2 text-sm"
              >
                <span className={cn('h-2 w-2 rounded-full', STATE_DOT[state])} aria-hidden="true" />
                <span className="font-bold tabular-nums text-paper">{counts[state]}</span>
                <span className="text-muted">{STATE_LABEL[state]}</span>
              </span>
            ))}
          </div>
        </div>

        <div className="mt-5">
          <EngineNote result={result} />
        </div>

        {result.fallbackReason && (
          <div
            role="status"
            data-testid="fallback-banner"
            className="mt-3 flex items-start gap-2.5 rounded-xl border border-accent/25 bg-accent/[0.06] px-4 py-3 text-sm leading-6 text-[#bae6fd]"
          >
            <Info className="mt-1 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
            <p>{result.fallbackReason}</p>
          </div>
        )}

        {/* Verdict at the top: Ready to quote only when the five quote fields are all Confirmed. */}
        <div
          role="status"
          data-testid="verdict"
          data-ready={verdict.ready ? 'true' : 'false'}
          className={cn(
            'mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border px-4 py-3.5',
            verdict.ready
              ? 'border-good/40 bg-good/[0.08]'
              : 'border-warn/35 bg-warn/[0.06]'
          )}
        >
          {verdict.ready ? (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-good" aria-hidden="true" />
          ) : (
            <AlertTriangle className="h-5 w-5 shrink-0 text-warn" aria-hidden="true" />
          )}
          <p
            className={cn(
              'text-base font-bold tracking-tight',
              verdict.ready ? 'text-[#6ee7b7]' : 'text-[#fcd34d]'
            )}
            data-testid="verdict-title"
          >
            {verdict.ready ? 'Ready to quote' : 'Not ready to quote'}
          </p>
          {verdict.ready ? (
            <p className="text-sm leading-6 text-muted" data-testid="verdict-detail">
              Deliverable, Pages, Features, Deadline and Budget are all Confirmed.
            </p>
          ) : (
            <p className="text-sm leading-6 text-muted" data-testid="verdict-detail">
              Still open:{' '}
              <span className="font-medium text-paper/90">
                {verdict.openFields.map((field) => field.label).join(', ')}
              </span>
              .
            </p>
          )}
        </div>
      </section>

      {/* On phones the brief comes first and the original request sits below it; on desktop
          the request stays on the left and the brief on the right. */}
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,0.84fr)_minmax(0,1.16fr)] xl:gap-8">
        <SourcePanel
          panelRef={sourceRef}
          text={result.originalText}
          flags={result.flaggedTerms}
          active={activeRange}
          onActivate={setActiveRange}
          collapsed={!sourceOpen}
          onToggle={() => setSourceOpen((open) => !open)}
          className="order-2 lg:order-1"
        />

        <section aria-label="Brief workspace" className="order-1 min-w-0 lg:order-2">
          <div
            role="tablist"
            aria-label="Review sections"
            className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-edge bg-card/80 p-1.5"
          >
            {tabs.map((tab, index) => {
              const selected = activeTab === tab.key;
              const Icon = tab.icon;
              return (
                <button
                  key={tab.key}
                  id={`tab-${tab.key}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls={`panel-${tab.key}`}
                  tabIndex={selected ? 0 : -1}
                  data-testid={`tab-${tab.key}`}
                  onClick={() => setActiveTab(tab.key)}
                  onKeyDown={(event) => handleTabKeyDown(event, index)}
                  className={cn(
                    'inline-flex min-w-0 flex-1 items-center justify-center gap-2 rounded-xl px-2.5 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                    selected
                      ? 'bg-accent text-ink shadow-[0_8px_24px_-12px_rgba(56,189,248,0.8)]'
                      : 'text-muted hover:bg-white/5 hover:text-paper'
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                      selected ? 'bg-ink/15 text-ink' : 'bg-white/5 text-muted'
                    )}
                  >
                    {tab.pill}
                  </span>
                </button>
              );
            })}
          </div>

          <div
            id={`panel-${activeTab}`}
            role="tabpanel"
            aria-labelledby={`tab-${activeTab}`}
            className="mt-4 animate-fade-in"
          >
            {activeTab === 'brief' && (
              <BriefTab
                fields={fields}
                activeKey={activeRange?.key ?? null}
                onShowEvidence={showEvidence}
                onValueChange={onFieldValueChange}
                onDraftChange={onFieldDraftChange}
                onConfirm={onFieldConfirm}
                onStateChange={onFieldStateChange}
                onReset={onFieldReset}
                onCopy={() => onCopy('brief')}
              />
            )}
            {activeTab === 'checklist' && (
              <ChecklistTab items={checklist} onChange={onChecklistChange} onCopy={() => onCopy('checklist')} />
            )}
            {activeTab === 'questions' && (
              <>
                <QuestionsTab
                  items={questions}
                  onChange={onQuestionsChange}
                  onCopy={() => onCopy('questions')}
                  onAskClient={onAskClient}
                  onCopyClientLink={onCopyClientLink}
                  onOpenReplyLink={onOpenReplyLink}
                  historyEnabled={historyEnabled}
                  changeLog={changeLog}
                  clientNotes={clientNotes}
                  onHistoryEnabledChange={onHistoryEnabledChange}
                />
                {replyLoading && <p role="status" className="mt-4 text-sm text-muted">Checking the client replies with the brief rules…</p>}
                {replyError && <p role="alert" className="mt-4 rounded-xl border border-bad/40 bg-bad/10 p-3 text-sm text-[#fda4af]">{replyError}</p>}
                <ClientReplyReview
                  items={clientReplyItems}
                  decisions={replyDecisions}
                  onAccept={onAcceptClientReply}
                  onReject={onRejectClientReply}
                />
              </>
            )}
          </div>
        </section>
      </div>

      <ScopeGuardPanel
        versions={scopeVersions}
        onMarkAsAgreed={onMarkAsAgreed}
        onCheckFollowup={onCheckFollowup}
        onApprove={onApproveFollowup}
      />
    </main>
  );
}

function EngineNote({ result }: { result: AnalysisResult }) {
  const stats = result.stats;

  if (result.engine === 'gemini+rules') {
    const quoteWord = stats.modelItems === 1 ? 'quote' : 'quotes';
    return (
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-5 text-muted" data-testid="engine-note">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 px-2.5 py-1 text-xs font-semibold text-accent">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          Gemini + rules
        </span>
        <span>
          AI proposed {stats.modelItems} {quoteWord} ·{' '}
          <span className="text-[#6ee7b7]">{stats.verifiedQuotes} verified verbatim</span>
          {stats.droppedQuotes > 0 && (
            <>
              {' '}
              · <span className="text-[#fda4af]">{stats.droppedQuotes} dropped</span>
            </>
          )}{' '}
          · every label decided in code
        </span>
      </p>
    );
  }

  // Rules-only: one quiet line — no rule-match counts and no timings.
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs leading-5 text-muted" data-testid="engine-note">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-edge bg-panel px-2.5 py-1 text-xs font-semibold text-paper/85">
        <ShieldCheck className="h-3.5 w-3.5 text-good" aria-hidden="true" />
        Rules-only engine
      </span>
      <span>quotes and labels checked in code</span>
    </div>
  );
}
