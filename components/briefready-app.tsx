'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  FileCheck2,
  Lock,
  PencilLine,
  RotateCcw,
} from 'lucide-react';
import { PasteScreen } from '@/components/paste-screen';
import { ReviewWorkspace } from '@/components/review-workspace';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { MAX_REQUEST_CHARS, MIN_REQUEST_CHARS } from '@/lib/constants';
import {
  clearPersistedState,
  isReviewEdited,
  loadPersistedState,
  savePersistedState,
} from '@/lib/storage';
import type {
  AnalysisResult,
  ChecklistItem,
  FieldKey,
  FieldState,
  QuestionItem,
} from '@/lib/types';
import { cn, copyTextToClipboard } from '@/lib/utils';
import {
  COPY_CONFIRM,
  applyQuestionChanges,
  buildBriefText,
  buildChecklistText,
  buildHandoffPack,
  buildQuestionsText,
  confirmField,
  editFieldDraft,
  editFieldState,
  editFieldValue,
  initChecklist,
  initQuestionState,
  isAnalysisResult,
  resetField,
  syncChecklist,
  syncQuestions,
  toEditableFields,
  type CopyKind,
  type EditableField,
  type QuestionSyncState,
} from '@/lib/workspace';

type Phase = 'input' | 'analyzing' | 'review';

/** Which action is waiting for the user to confirm replacing an edited review. */
type PendingReplace = 'new' | 'analyze';

interface WorkspaceState extends QuestionSyncState {
  fields: EditableField[];
  checklist: ChecklistItem[];
}

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'error';
}

function readErrorMessage(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const error = (payload as { error?: unknown }).error;
  if (!error || typeof error !== 'object') return null;
  const message = (error as { message?: unknown }).message;
  return typeof message === 'string' && message.trim().length > 0 ? message : null;
}

function readAnalysis(payload: unknown): unknown {
  if (!payload || typeof payload !== 'object') return null;
  return (payload as { analysis?: unknown }).analysis ?? null;
}

export function BriefReadyApp() {
  const [phase, setPhase] = useState<Phase>('input');
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceState | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [focusTick, setFocusTick] = useState(0);
  // Saved request/review are read after mount (never during server rendering).
  const [hydrated, setHydrated] = useState(false);
  const [pendingReplace, setPendingReplace] = useState<PendingReplace | null>(null);

  const inFlightRef = useRef(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Restore the request and review saved in this browser (if any).
  useEffect(() => {
    const saved = loadPersistedState();
    if (saved) {
      setText(saved.text || (saved.result ? saved.result.originalText : ''));
      if (saved.result && saved.workspace) {
        setResult(saved.result);
        setWorkspace(saved.workspace);
        setPhase('review');
      }
    }
    setHydrated(true);
  }, []);

  // Save the request and review in this browser whenever they change (after restore).
  useEffect(() => {
    if (!hydrated) return;
    savePersistedState({ version: 1, text, result, workspace });
  }, [hydrated, text, result, workspace]);

  const showToast = useCallback((message: string, tone: ToastState['tone'] = 'success') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), message, tone });
    toastTimerRef.current = setTimeout(() => setToast(null), 2800);
  }, []);

  const hasEditedReview = Boolean(result && workspace && isReviewEdited(result, workspace));

  const runAnalyze = useCallback(async () => {
    if (inFlightRef.current) return;

    const trimmed = text.trim();
    if (trimmed.length < MIN_REQUEST_CHARS) {
      setError(`Paste a little more detail — at least ${MIN_REQUEST_CHARS} characters.`);
      return;
    }
    if (text.length > MAX_REQUEST_CHARS) {
      setError(`Requests are limited to ${MAX_REQUEST_CHARS.toLocaleString('en-US')} characters.`);
      return;
    }

    inFlightRef.current = true;
    setError(null);
    setPhase('analyzing');
    window.scrollTo({ top: 0 });

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 35_000);

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: trimmed }),
        signal: controller.signal,
      });

      let payload: unknown = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }

      if (!response.ok) {
        throw new Error(
          readErrorMessage(payload) ?? 'BriefReady could not analyze that request. Please try again.'
        );
      }

      const analysis = readAnalysis(payload);
      if (!isAnalysisResult(analysis)) {
        throw new Error('The analyzer sent back an unexpected response. Please try again.');
      }

      setResult(analysis);
      setWorkspace({
        fields: toEditableFields(analysis.fields),
        checklist: initChecklist(analysis.fields),
        ...initQuestionState(analysis.fields),
      });
      setPhase('review');
      window.scrollTo({ top: 0 });
    } catch (caught) {
      const aborted = caught instanceof Error && caught.name === 'AbortError';
      let message = 'Something went wrong while analyzing that request. Please try again.';
      if (aborted) {
        message = 'The analysis took too long. Please try again.';
      } else if (caught instanceof TypeError) {
        message = 'Couldn’t reach the analyzer. Check your connection and try again.';
      } else if (caught instanceof Error && caught.message) {
        message = caught.message;
      }
      setError(message);
      setPhase('input');
      window.scrollTo({ top: 0 });
    } finally {
      clearTimeout(timeout);
      inFlightRef.current = false;
    }
  }, [text]);

  /** Re-analyzing replaces any existing review; ask first when it has edits. */
  const handleAnalyze = useCallback(() => {
    if (inFlightRef.current) return;

    const trimmed = text.trim();
    if (trimmed.length < MIN_REQUEST_CHARS) {
      setError(`Paste a little more detail — at least ${MIN_REQUEST_CHARS} characters.`);
      return;
    }
    if (text.length > MAX_REQUEST_CHARS) {
      setError(`Requests are limited to ${MAX_REQUEST_CHARS.toLocaleString('en-US')} characters.`);
      return;
    }
    if (hasEditedReview) {
      setPendingReplace('analyze');
      return;
    }
    void runAnalyze();
  }, [text, hasEditedReview, runAnalyze]);

  const applyField = useCallback(
    (key: FieldKey, updater: (field: EditableField) => EditableField) => {
      setWorkspace((current) => {
        if (!current) return current;
        const nextFields = current.fields.map((field) =>
          field.key === key ? updater(field) : field
        );
        return {
          ...current,
          ...syncQuestions(current, nextFields),
          fields: nextFields,
          checklist: syncChecklist(current.checklist, current.fields, nextFields),
        };
      });
    },
    []
  );

  const handleFieldValueChange = useCallback(
    (key: FieldKey, value: string) => applyField(key, (field) => editFieldValue(field, value)),
    [applyField]
  );

  const handleFieldDraftChange = useCallback(
    (key: FieldKey, draft: string) => applyField(key, (field) => editFieldDraft(field, draft)),
    [applyField]
  );

  const handleFieldConfirm = useCallback(
    (key: FieldKey) => applyField(key, (field) => confirmField(field)),
    [applyField]
  );

  const handleFieldStateChange = useCallback(
    (key: FieldKey, state: FieldState) =>
      applyField(key, (field) => (field.state === state ? field : editFieldState(field, state))),
    [applyField]
  );

  const handleFieldReset = useCallback(
    (key: FieldKey) => applyField(key, (field) => resetField(field)),
    [applyField]
  );

  const handleChecklistChange = useCallback((items: ChecklistItem[]) => {
    setWorkspace((current) => (current ? { ...current, checklist: items } : current));
  }, []);

  const handleQuestionsChange = useCallback((items: QuestionItem[]) => {
    setWorkspace((current) => (current ? { ...current, ...applyQuestionChanges(current, items) } : current));
  }, []);

  const handleCopy = useCallback(
    async (kind: CopyKind) => {
      if (!result || !workspace) return;
      const { fields, checklist, questions } = workspace;
      let output: string;
      switch (kind) {
        case 'brief':
          output = buildBriefText(fields, result.originalText);
          break;
        case 'checklist':
          output = buildChecklistText(checklist);
          break;
        case 'questions':
          output = buildQuestionsText(questions);
          break;
        default:
          output = buildHandoffPack({
            fields,
            checklist,
            questions,
            originalText: result.originalText,
          });
      }
      try {
        await copyTextToClipboard(output);
        showToast(`${COPY_CONFIRM[kind]} copied with your edits and labels.`);
      } catch {
        showToast('Couldn’t reach the clipboard. Select the text you need and copy it manually.', 'error');
      }
    },
    [result, workspace, showToast]
  );

  const handleEditRequest = useCallback(() => {
    setPhase('input');
    setError(null);
    setFocusTick((tick) => tick + 1);
    window.scrollTo({ top: 0 });
  }, []);

  const handleReturnToReview = useCallback(() => {
    if (!result || !workspace) return;
    setPhase('review');
    setError(null);
    window.scrollTo({ top: 0 });
  }, [result, workspace]);

  const clearToNewRequest = useCallback(() => {
    setPendingReplace(null);
    setPhase('input');
    setText('');
    setError(null);
    setResult(null);
    setWorkspace(null);
    setFocusTick((tick) => tick + 1);
    clearPersistedState();
    window.scrollTo({ top: 0 });
  }, []);

  /** New request discards the review; ask first when it has edits. */
  const handleNewRequest = useCallback(() => {
    if (hasEditedReview) {
      setPendingReplace('new');
      return;
    }
    clearToNewRequest();
  }, [hasEditedReview, clearToNewRequest]);

  const handleConfirmReplace = useCallback(() => {
    const action = pendingReplace;
    setPendingReplace(null);
    if (action === 'new') {
      clearToNewRequest();
    } else if (action === 'analyze') {
      void runAnalyze();
    }
  }, [pendingReplace, clearToNewRequest, runAnalyze]);

  const handleCancelReplace = useCallback(() => setPendingReplace(null), []);

  const hasExistingReview = Boolean(result && workspace);
  const canReturnToReview = Boolean(hasExistingReview && result && text.trim() === result.originalText);
  const inReview = phase === 'review' && result !== null && workspace !== null;

  return (
    <div className="relative flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-edge/70 bg-ink/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-[88rem] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-accent to-good text-ink shadow-[0_8px_22px_-8px_rgba(56,189,248,0.8)]">
              <FileCheck2 className="h-5 w-5" strokeWidth={2.4} aria-hidden="true" />
            </span>
            <span className="leading-tight">
              <span className="block text-[15px] font-bold tracking-tight text-paper">BriefReady</span>
              <span className="block text-[10px] font-medium uppercase tracking-[0.18em] text-muted">
                by TechVanta
              </span>
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {inReview ? (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleEditRequest}
                  className="hidden sm:inline-flex"
                  data-testid="header-edit"
                >
                  <PencilLine className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit request
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleEditRequest}
                  aria-label="Edit request"
                  className="sm:hidden"
                  data-testid="header-edit-mobile"
                >
                  <PencilLine className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleNewRequest}
                  className="hidden sm:inline-flex"
                  data-testid="header-new"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  New request
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleNewRequest}
                  aria-label="New request"
                  className="sm:hidden"
                  data-testid="header-new-mobile"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => handleCopy('pack')}
                  data-testid="copy-pack-header"
                  className="ml-1"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="sm:hidden">Copy pack</span>
                  <span className="hidden sm:inline">Copy full pack</span>
                </Button>
              </>
            ) : (
              <>
                <a
                  href="#how-it-works"
                  className="hidden rounded-lg px-3 py-1.5 text-sm font-medium text-muted transition-colors hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:inline-block"
                >
                  How it works
                </a>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-edge bg-card/70 px-3 py-1.5 text-xs text-muted">
                  <Lock className="h-3 w-3 shrink-0 text-good" aria-hidden="true" />
                  <span>
                    <span className="hidden sm:inline">No sign-in · </span>
                    saved only in this browser
                  </span>
                </span>
              </>
            )}
          </div>
        </div>
      </header>

      {inReview ? (
        <ReviewWorkspace
          result={result}
          fields={workspace.fields}
          checklist={workspace.checklist}
          questions={workspace.questions}
          onFieldValueChange={handleFieldValueChange}
          onFieldDraftChange={handleFieldDraftChange}
          onFieldConfirm={handleFieldConfirm}
          onFieldStateChange={handleFieldStateChange}
          onFieldReset={handleFieldReset}
          onChecklistChange={handleChecklistChange}
          onQuestionsChange={handleQuestionsChange}
          onCopy={handleCopy}
        />
      ) : (
        <PasteScreen
          text={text}
          onTextChange={(value) => {
            setText(value);
            if (error) setError(null);
          }}
          onAnalyze={handleAnalyze}
          onUseExample={(value) => {
            setText(value);
            setError(null);
          }}
          loading={phase === 'analyzing'}
          error={error}
          focusTick={focusTick}
          hasExistingReview={hasExistingReview}
          canReturnToReview={canReturnToReview}
          onReturnToReview={handleReturnToReview}
        />
      )}

      {pendingReplace && (
        <ConfirmDialog
          title={pendingReplace === 'new' ? 'Start a new request?' : 'Replace your edited review?'}
          body={
            pendingReplace === 'new'
              ? 'Your current review has edits saved only in this browser. Starting a new request will discard them.'
              : 'Analyzing again replaces the edits in your current review. Copy anything you need before continuing.'
          }
          confirmLabel={pendingReplace === 'new' ? 'Discard and start new' : 'Replace and analyze'}
          cancelLabel="Keep my review"
          onConfirm={handleConfirmReplace}
          onCancel={handleCancelReplace}
        />
      )}

      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4"
      >
        {toast && (
          <div
            key={toast.id}
            data-testid="toast"
            className={cn(
              'animate-fade-up flex max-w-md items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium shadow-2xl backdrop-blur',
              toast.tone === 'error'
                ? 'border-bad/40 bg-[#2a1620]/95 text-[#fecdd3]'
                : 'border-good/35 bg-[#0f2a22]/95 text-[#a7f3d0]'
            )}
          >
            {toast.tone === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{toast.message}</span>
          </div>
        )}
      </div>
    </div>
  );
}
