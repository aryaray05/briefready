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
import { ClientClarificationPage } from '@/components/client-clarification-page';
import { ReviewWorkspace } from '@/components/review-workspace';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { MAX_REQUEST_CHARS, MIN_REQUEST_CHARS } from '@/lib/constants';
import { analyze } from '@/lib/client-analysis';
import { analyzeSources, sourceInputSignature } from '@/lib/multi-source';
import {
  analyzeScopeFollowup,
  makeScopeVersionSnapshot,
  type ScopeFollowupReport,
  type ScopeVersionChange,
  type ScopeVersionSnapshot,
} from '@/lib/scope-guard';
import {
  MAX_SOURCE_DOCUMENTS,
  MAX_SOURCE_TEXT_CHARS,
  readUploadedSource,
  type SourceDocument,
} from '@/lib/source-documents';
import {
  CLIENT_LINK_PREFIX,
  buildClientReplyAnalysisText,
  createClientReplyReviewItems,
  createClientRequestPayload,
  encodeClientLink,
  parseClientLink,
  type ClientLinkPayload,
  type ClientReplyPayload,
  type ClientReplyReviewItem,
} from '@/lib/client-clarification';
import {
  clearPersistedState,
  isReviewEdited,
  loadPersistedState,
  savePersistedState,
} from '@/lib/storage';
import type {
  AnalysisResult,
  ChangeLogEntry,
  ChecklistItem,
  Evidence,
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
  makeId,
  STATE_LABEL,
  syncChecklist,
  syncQuestions,
  toEditableFields,
  type CopyKind,
  type EditableField,
  type QuestionSyncState,
} from '@/lib/workspace';
import { TO_BE_CONFIRMED } from '@/lib/values';

type Phase = 'input' | 'analyzing' | 'review';

/** Which action is waiting for the user to confirm replacing an edited review. */
type PendingReplace = 'new' | 'analyze';

interface WorkspaceState extends QuestionSyncState {
  fields: EditableField[];
  checklist: ChecklistItem[];
  clientRequestId?: string;
  historyEnabled?: boolean;
  changeLog?: ChangeLogEntry[];
  clientNotes?: string[];
  replyDecisions?: Record<string, 'accepted' | 'rejected'>;
  sourceSignature?: string;
  scopeVersions?: ScopeVersionSnapshot[];
}

type ShareRoute =
  | { type: 'request'; payload: Extract<ClientLinkPayload, { type: 'request' }> }
  | { type: 'reply'; payload: ClientReplyPayload }
  | { type: 'error'; message: string };

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'error';
}

function fieldHistoryValue(field: Pick<EditableField, 'state' | 'value' | 'draft'>): string {
  const value = field.draft ?? field.value;
  return `${STATE_LABEL[field.state]} · ${value || 'To be confirmed'}`.slice(0, 400);
}

function addHistoryEntry(
  entries: ChangeLogEntry[] | undefined,
  item: Omit<ChangeLogEntry, 'id' | 'at'>
): ChangeLogEntry[] {
  return [
    ...(entries ?? []),
    { ...item, id: makeId('change'), at: new Date().toISOString() },
  ].slice(-100);
}

function clientReplyDecisionKey(replyId: string, itemId: string): string {
  return `${replyId}:${itemId}`;
}

export function BriefReadyApp() {
  const [phase, setPhase] = useState<Phase>('input');
  const [text, setText] = useState('');
  const [sourceName, setSourceName] = useState('Client request');
  const [clientName, setClientName] = useState('');
  const [sourceDocuments, setSourceDocuments] = useState<SourceDocument[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceState | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [focusTick, setFocusTick] = useState(0);
  const [shareRoute, setShareRoute] = useState<ShareRoute | null>(null);
  const [classifiedReply, setClassifiedReply] = useState<{ replyId: string; items: ClientReplyReviewItem[] } | null>(null);
  const [replyLoading, setReplyLoading] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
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

  useEffect(() => {
    const syncRoute = () => {
      const hash = window.location.hash;
      if (!hash.startsWith('#briefready')) {
        setShareRoute(null);
        return;
      }
      const parsed = parseClientLink(hash);
      if (!parsed.ok) {
        setShareRoute({ type: 'error', message: parsed.error });
      } else if (parsed.payload.type === 'request') {
        setShareRoute({ type: 'request', payload: parsed.payload });
      } else {
        setShareRoute({ type: 'reply', payload: parsed.payload });
      }
    };
    syncRoute();
    window.addEventListener('hashchange', syncRoute);
    return () => window.removeEventListener('hashchange', syncRoute);
  }, []);

  // Restore the request and review saved in this browser (if any).
  useEffect(() => {
    const saved = loadPersistedState();
    if (saved) {
      setText(saved.text || (saved.result ? saved.result.originalText : ''));
      setSourceName(saved.sourceName ?? 'Client request');
      setClientName(saved.clientName ?? '');
      setSourceDocuments(saved.sourceDocuments ?? []);
      if (saved.result && saved.workspace) {
        setResult(saved.result);
        setWorkspace({
          ...saved.workspace,
          historyEnabled: saved.workspace.historyEnabled ?? false,
          changeLog: saved.workspace.changeLog ?? [],
          clientNotes: saved.workspace.clientNotes ?? [],
          replyDecisions: saved.workspace.replyDecisions ?? {},
          scopeVersions: saved.workspace.scopeVersions ?? [],
        });
        setPhase('review');
      }
    }
    setHydrated(true);
  }, []);

  // Save the request and review in this browser whenever they change (after restore).
  useEffect(() => {
    if (!hydrated) return;
    savePersistedState({ version: 1, text, result, workspace, sourceName, clientName, sourceDocuments });
  }, [hydrated, text, result, workspace, sourceName, clientName, sourceDocuments]);

  useEffect(() => {
    if (shareRoute?.type !== 'reply' || !hydrated || !workspace || workspace.clientRequestId !== shareRoute.payload.id) {
      setReplyLoading(false);
      setReplyError(null);
      return;
    }

    const reply = shareRoute.payload;
    const analysisText = buildClientReplyAnalysisText([
      ...reply.answers.map((answer) => ({ fieldKey: answer.fieldKey, answer: answer.answer })),
      ...reply.corrections.map((correction) => ({ fieldKey: correction.fieldKey, answer: correction.correctedValue })),
    ]);
    if (analysisText.trim().length < MIN_REQUEST_CHARS) {
      setClassifiedReply({ replyId: reply.id, items: createClientReplyReviewItems(reply, null) });
      setReplyLoading(false);
      setReplyError(null);
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 35_000);
    setReplyLoading(true);
    setReplyError(null);
    void analyze(analysisText, controller.signal)
      .then((raw) => {
        if (!isAnalysisResult(raw)) throw new Error('This reply could not be checked. Paste the link again or ask for a new one.');
        setClassifiedReply({ replyId: reply.id, items: createClientReplyReviewItems(reply, raw) });
      })
      .catch((caught) => {
        const aborted = caught instanceof Error && caught.name === 'AbortError';
        setReplyError(aborted ? 'Checking the reply took too long. Try opening the link again.' : caught instanceof Error ? caught.message : 'Could not check this reply.');
      })
      .finally(() => {
        clearTimeout(timeout);
        setReplyLoading(false);
      });
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [shareRoute, hydrated, workspace?.clientRequestId]);

  const showToast = useCallback((message: string, tone: ToastState['tone'] = 'success') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), message, tone });
    toastTimerRef.current = setTimeout(() => setToast(null), 2800);
  }, []);

  const hasEditedReview = Boolean(result && workspace && isReviewEdited(result, workspace));

  const runAnalyze = useCallback(async () => {
    if (inFlightRef.current) return;

    const trimmed = text.trim();
    const sourceLength = text.length + sourceDocuments.reduce((sum, source) => sum + source.text.length, 0);
    if (sourceLength < MIN_REQUEST_CHARS) {
      setError(`Paste a little more detail — at least ${MIN_REQUEST_CHARS} characters.`);
      return;
    }
    if (text.length > MAX_REQUEST_CHARS) {
      setError(`Requests are limited to ${MAX_REQUEST_CHARS.toLocaleString('en-US')} characters.`);
      return;
    }
    if (sourceLength > MAX_SOURCE_TEXT_CHARS) {
      setError(`Combined source text is limited to ${MAX_SOURCE_TEXT_CHARS.toLocaleString('en-US')} characters.`);
      return;
    }
    if (sourceDocuments.length + 1 > MAX_SOURCE_DOCUMENTS) {
      setError(`Use up to ${MAX_SOURCE_DOCUMENTS} named sources in one review.`);
      return;
    }

    inFlightRef.current = true;
    setError(null);
    setPhase('analyzing');
    window.scrollTo({ top: 0 });

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 35_000);

    try {
      const inputSources: SourceDocument[] = [
        { id: 'primary-source', name: sourceName.trim() || 'Client request', kind: 'text', text, clientName },
        ...sourceDocuments,
      ];
      const analysis = await analyzeSources(inputSources, async (requestText) => {
        const raw = await analyze(requestText, controller.signal);
        if (!isAnalysisResult(raw)) throw new Error('The analyzer sent back an unexpected response. Please try again.');
        return raw;
      });
      const signature = sourceInputSignature(text, sourceName, clientName, sourceDocuments);

      setResult(analysis);
      setWorkspace({
        fields: toEditableFields(analysis.fields),
        checklist: initChecklist(analysis.fields),
        ...initQuestionState(analysis.fields),
        historyEnabled: false,
        changeLog: [],
        clientNotes: [],
        replyDecisions: {},
        sourceSignature: signature,
        scopeVersions: [],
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
  }, [text, sourceName, clientName, sourceDocuments]);

  /** Re-analyzing replaces any existing review; ask first when it has edits. */
  const handleAnalyze = useCallback(() => {
    if (inFlightRef.current) return;

    const sourceLength = text.length + sourceDocuments.reduce((sum, source) => sum + source.text.length, 0);
    if (sourceLength < MIN_REQUEST_CHARS) {
      setError(`Paste a little more detail — at least ${MIN_REQUEST_CHARS} characters.`);
      return;
    }
    if (text.length > MAX_REQUEST_CHARS) {
      setError(`Requests are limited to ${MAX_REQUEST_CHARS.toLocaleString('en-US')} characters.`);
      return;
    }
    if (sourceLength > MAX_SOURCE_TEXT_CHARS) {
      setError(`Combined source text is limited to ${MAX_SOURCE_TEXT_CHARS.toLocaleString('en-US')} characters.`);
      return;
    }
    if (sourceDocuments.length + 1 > MAX_SOURCE_DOCUMENTS) {
      setError(`Use up to ${MAX_SOURCE_DOCUMENTS} named sources in one review.`);
      return;
    }
    if (hasEditedReview) {
      setPendingReplace('analyze');
      return;
    }
    void runAnalyze();
  }, [text, sourceDocuments, hasEditedReview, runAnalyze]);

  const applyField = useCallback(
    (key: FieldKey, updater: (field: EditableField) => EditableField, logChange = true) => {
      setWorkspace((current) => {
        if (!current) return current;
        const before = current.fields.find((field) => field.key === key);
        const nextFields = current.fields.map((field) =>
          field.key === key ? updater(field) : field
        );
        const after = nextFields.find((field) => field.key === key);
        const changeLog =
          logChange && current.historyEnabled && before && after && fieldHistoryValue(before) !== fieldHistoryValue(after)
            ? addHistoryEntry(current.changeLog, {
                actor: 'me',
                fieldKey: key,
                fieldLabel: after.label,
                from: fieldHistoryValue(before),
                to: fieldHistoryValue(after),
              })
            : current.changeLog;
        return {
          ...current,
          ...syncQuestions(current, nextFields),
          fields: nextFields,
          checklist: syncChecklist(current.checklist, current.fields, nextFields),
          changeLog,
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
    (key: FieldKey, draft: string) => applyField(key, (field) => editFieldDraft(field, draft), false),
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

  const handleAskClient = useCallback((): string | null => {
    if (!workspace) return null;
    try {
      const id = makeId('review');
      const payload = createClientRequestPayload(id, workspace.fields, workspace.questions);
      const link = `${window.location.origin}${window.location.pathname}${window.location.search}${encodeClientLink(payload)}`;
      setWorkspace((current) => current ? { ...current, clientRequestId: id } : current);
      return link;
    } catch (caught) {
      showToast(caught instanceof Error ? caught.message : 'Could not create a client link.', 'error');
      return null;
    }
  }, [workspace, showToast]);

  const handleCopyClientLink = useCallback(async (link: string) => {
    try {
      await copyTextToClipboard(link);
      showToast('Client review link copied.');
    } catch {
      showToast('Couldn’t reach the clipboard. Select the link and copy it manually.', 'error');
    }
  }, [showToast]);

  const handleOpenReplyLink = useCallback((input: string): string | null => {
    const parsed = parseClientLink(input);
    if (!parsed.ok) return parsed.error;
    if (parsed.payload.type !== 'reply') {
      return 'This is the original client question link. Paste the reply link the client sent back.';
    }
    const hash = encodeClientLink(parsed.payload);
    setClassifiedReply(null);
    setReplyError(null);
    window.location.hash = hash.slice(1);
    return null;
  }, []);

  const handleHistoryEnabledChange = useCallback((enabled: boolean) => {
    setWorkspace((current) => current ? { ...current, historyEnabled: enabled } : current);
  }, []);

  const handleMarkAsAgreed = useCallback(() => {
    setWorkspace((current) => {
      if (!current || (current.scopeVersions ?? []).some((version) => version.version === 1)) return current;
      const versionOne = makeScopeVersionSnapshot(1, current.fields);
      return { ...current, scopeVersions: [versionOne, ...(current.scopeVersions ?? [])].sort((a, b) => a.version - b.version) };
    });
  }, []);

  const handleCheckFollowup = useCallback(async (followupText: string): Promise<ScopeFollowupReport> => {
    const versionOne = workspace?.scopeVersions?.find((version) => version.version === 1);
    if (!versionOne) throw new Error('Mark the brief as agreed before checking a follow-up.');
    return analyzeScopeFollowup(followupText, versionOne.fields, async (requestText) => {
      const raw = await analyze(requestText);
      if (!isAnalysisResult(raw)) throw new Error('The analyzer sent back an unexpected response. Please try again.');
      return raw;
    });
  }, [workspace?.scopeVersions]);

  const handleApproveFollowup = useCallback((report: ScopeFollowupReport) => {
    if (!result || !workspace) return;
    const scopeVersions = workspace.scopeVersions ?? [];
    if (!scopeVersions.some((version) => version.version === 1) || scopeVersions.some((version) => version.version === 2)) return;

    const sectionStart = result.originalText.length;
    const heading = `${result.originalText.endsWith('\n') ? '\n' : '\n\n'}Client follow-up:\n`;
    const evidenceStart = sectionStart + heading.length;
    const appendedText = `${result.originalText}${heading}${report.text}`;
    const nextFields = workspace.fields.map((field) => {
      const changes = report.items.filter((item) => item.fieldKey === field.key);
      if (changes.length === 0) return field;
      const addedEvidence: Evidence[] = changes.flatMap((item) => {
        if (!item.evidence) return [];
        const conflicting = item.category !== 'New';
        return [{
          ...item.evidence,
          id: `${item.fieldKey}:${evidenceStart + item.evidence.start}:${evidenceStart + item.evidence.end}:scope-v2`,
          start: evidenceStart + item.evidence.start,
          end: evidenceStart + item.evidence.end,
          state: conflicting ? 'unclear' as const : item.evidence.state,
          reason: conflicting ? 'Conflicts with the agreed version 1; confirm the scope change.' : item.reason,
          flags: conflicting ? [...new Set([...item.evidence.flags, 'conflicting with version 1'])] : item.evidence.flags,
          source: 'client' as const,
          sourceName: 'Client follow-up',
          sourceId: 'scope-followup-v2',
          location: 'Follow-up message',
        }];
      });
      const next = { ...field, evidence: [...field.evidence, ...addedEvidence], changedBy: 'client' as const };
      const featureAdditions = changes.filter((item) => item.category === 'New' && item.fieldKey === 'features');
      if (featureAdditions.length > 0 && field.key === 'features') {
        const existing = field.state === 'confirmed' && field.value !== TO_BE_CONFIRMED ? field.value.split(/\s+\+\s+|\s+·\s+/) : [];
        for (const item of featureAdditions) {
          if (!existing.some((value) => value.toLocaleLowerCase() === item.value.toLocaleLowerCase())) existing.push(item.value);
        }
        next.state = 'confirmed';
        next.value = existing.join(' + ');
        next.draft = undefined;
        next.why = 'Updated after approving a new feature in the client follow-up.';
      }
      for (const item of changes) {
        if (item.category === 'New' && field.key !== 'features' && field.state === 'missing') {
          next.state = item.state;
          next.value = item.state === 'confirmed' ? item.value : TO_BE_CONFIRMED;
          next.draft = undefined;
          next.why = 'Updated after approving new information in the client follow-up.';
        } else if (item.category !== 'New') {
          next.state = 'unclear';
          next.value = TO_BE_CONFIRMED;
          next.draft = item.value === TO_BE_CONFIRMED ? undefined : item.value;
          next.why = 'The client follow-up differs from version 1. Confirm the updated scope.';
        }
      }
      return next;
    });

    const changes: ScopeVersionChange[] = report.items.map((item) => {
      const before = workspace.fields.find((field) => field.key === item.fieldKey)!;
      const after = nextFields.find((field) => field.key === item.fieldKey)!;
      return {
        category: item.category,
        fieldKey: item.fieldKey,
        fieldLabel: item.fieldLabel,
        quote: item.quote,
        before: fieldHistoryValue(before),
        after: fieldHistoryValue(after),
      };
    });
    const versionTwo = makeScopeVersionSnapshot(2, nextFields, changes);
    const updatedWorkspace: WorkspaceState = {
      ...workspace,
      ...syncQuestions(workspace, nextFields),
      fields: nextFields,
      checklist: syncChecklist(workspace.checklist, workspace.fields, nextFields),
      scopeVersions: [...scopeVersions, versionTwo],
    };
    setWorkspace(updatedWorkspace);
    setResult({ ...result, originalText: appendedText });
  }, [result, workspace]);

  const handleClientReplyDecision = useCallback((item: ClientReplyReviewItem, decision: 'accepted' | 'rejected') => {
    if (shareRoute?.type !== 'reply') return;
    const replyId = shareRoute.payload.id;
    const decisionKey = clientReplyDecisionKey(replyId, item.id);
    setWorkspace((current) => {
      if (!current || current.replyDecisions?.[decisionKey]) return current;

      let nextFields = current.fields;
      let changeLog = current.changeLog ?? [];
      let clientNotes = current.clientNotes ?? [];

      if (decision === 'accepted') {
        if (item.fieldKey) {
          const before = current.fields.find((field) => field.key === item.fieldKey);
          if (before) {
            nextFields = current.fields.map((field) => {
              if (field.key !== item.fieldKey) return field;
              const previousEvidence = item.kind === 'correction'
                ? field.evidence.map((evidence) => ({
                    ...evidence,
                    state: 'unclear' as const,
                    reason: 'The client marked this earlier line as wrong.',
                  }))
                : field.evidence;
              return {
                ...field,
                state: item.state,
                value: item.state === 'confirmed' ? item.value : 'To be confirmed',
                draft: undefined,
                changedBy: 'client' as const,
                evidence: item.evidence ? [...previousEvidence, item.evidence] : previousEvidence,
                why: item.reason,
              };
            });
            const after = nextFields.find((field) => field.key === item.fieldKey)!;
            if (current.historyEnabled && fieldHistoryValue(before) !== fieldHistoryValue(after)) {
              changeLog = addHistoryEntry(changeLog, {
                actor: 'client',
                fieldKey: item.fieldKey,
                fieldLabel: item.fieldLabel,
                from: fieldHistoryValue(before),
                to: fieldHistoryValue(after),
              });
            }
          }
        } else {
          clientNotes = [...clientNotes, `${item.fieldLabel}: ${item.answer}`.slice(0, 500)].slice(-30);
          if (current.historyEnabled) {
            changeLog = addHistoryEntry(changeLog, {
              actor: 'client',
              fieldKey: null,
              fieldLabel: item.fieldLabel,
              from: 'Open custom question',
              to: item.answer.slice(0, 300),
            });
          }
        }
      } else if (current.historyEnabled) {
        changeLog = addHistoryEntry(changeLog, {
          actor: 'me',
          fieldKey: item.fieldKey,
          fieldLabel: item.fieldLabel,
          from: 'Client reply pending',
          to: 'Rejected; brief unchanged',
        });
      }

      const replyDecisions = Object.fromEntries(
        [...Object.entries(current.replyDecisions ?? {}), [decisionKey, decision]].slice(-100)
      ) as Record<string, 'accepted' | 'rejected'>;
      return {
        ...current,
        ...syncQuestions(current, nextFields),
        fields: nextFields,
        checklist: syncChecklist(current.checklist, current.fields, nextFields),
        changeLog,
        clientNotes,
        replyDecisions,
      };
    });
  }, [shareRoute]);

  const handleAcceptClientReply = useCallback(
    (item: ClientReplyReviewItem) => handleClientReplyDecision(item, 'accepted'),
    [handleClientReplyDecision]
  );
  const handleRejectClientReply = useCallback(
    (item: ClientReplyReviewItem) => handleClientReplyDecision(item, 'rejected'),
    [handleClientReplyDecision]
  );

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

  const handleAddTextSource = useCallback(() => {
    setSourceDocuments((current) => current.length + 1 >= MAX_SOURCE_DOCUMENTS ? current : [
      ...current,
      {
        id: makeId('source'),
        name: `Source ${current.length + 2}`,
        kind: 'text',
        text: '',
      },
    ]);
  }, []);

  const handleUploadSources = useCallback(async (files: File[]) => {
    if (files.length + sourceDocuments.length + 1 > MAX_SOURCE_DOCUMENTS) {
      throw new Error(`Use up to ${MAX_SOURCE_DOCUMENTS} named sources in one review.`);
    }
    const added: SourceDocument[] = [];
    for (const file of files) added.push(await readUploadedSource(file));
    setSourceDocuments((current) => current.length + added.length + 1 > MAX_SOURCE_DOCUMENTS
      ? current
      : [...current, ...added]);
  }, [sourceDocuments.length]);

  const clearToNewRequest = useCallback(() => {
    setPendingReplace(null);
    setPhase('input');
    setText('');
    setSourceName('Client request');
    setClientName('');
    setSourceDocuments([]);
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

  const handleReturnFromClientLink = useCallback(() => {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    setShareRoute(null);
    setClassifiedReply(null);
    setReplyError(null);
  }, []);

  const hasExistingReview = Boolean(result && workspace);
  const currentSourceSignature = sourceInputSignature(text, sourceName, clientName, sourceDocuments);
  const canReturnToReview = Boolean(
    hasExistingReview && result && workspace &&
    (workspace.sourceSignature
      ? currentSourceSignature === workspace.sourceSignature
      : text.trim() === result.originalText)
  );
  const inReview = phase === 'review' && result !== null && workspace !== null;
  const matchingReply = shareRoute?.type === 'reply' && workspace?.clientRequestId === shareRoute.payload.id;
  const clientReplyItems = matchingReply && classifiedReply?.replyId === shareRoute.payload.id
    ? classifiedReply.items
    : [];

  if (shareRoute?.type === 'request') {
    return <ClientClarificationPage request={shareRoute.payload} />;
  }
  if (shareRoute?.type === 'error') {
    return <ClientLinkErrorScreen message={shareRoute.message} onReturn={handleReturnFromClientLink} />;
  }
  if (shareRoute?.type === 'reply') {
    if (!hydrated) {
      return <ClientLinkLoadingScreen />;
    }
    if (!result || !workspace || workspace.clientRequestId !== shareRoute.payload.id) {
      return <ClientReplyMissingScreen hasSavedReview={Boolean(result && workspace)} onReturn={handleReturnFromClientLink} />;
    }
  }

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
          initialTab={shareRoute?.type === 'reply' ? 'questions' : 'brief'}
          onAskClient={handleAskClient}
          onCopyClientLink={handleCopyClientLink}
          onOpenReplyLink={handleOpenReplyLink}
          historyEnabled={workspace.historyEnabled ?? false}
          changeLog={workspace.changeLog ?? []}
          clientNotes={workspace.clientNotes ?? []}
          onHistoryEnabledChange={handleHistoryEnabledChange}
          clientReplyItems={clientReplyItems}
          replyDecisions={workspace.replyDecisions ?? {}}
          replyLoading={Boolean(matchingReply && replyLoading)}
          replyError={matchingReply ? replyError : null}
          onAcceptClientReply={handleAcceptClientReply}
          onRejectClientReply={handleRejectClientReply}
          scopeVersions={workspace.scopeVersions ?? []}
          onMarkAsAgreed={handleMarkAsAgreed}
          onCheckFollowup={handleCheckFollowup}
          onApproveFollowup={handleApproveFollowup}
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
            setSourceName('Client request');
            setClientName('');
            setSourceDocuments([]);
            setError(null);
          }}
          loading={phase === 'analyzing'}
          error={error}
          focusTick={focusTick}
          hasExistingReview={hasExistingReview}
          canReturnToReview={canReturnToReview}
          onReturnToReview={handleReturnToReview}
          sourceName={sourceName}
          onSourceNameChange={setSourceName}
          clientName={clientName}
          onClientNameChange={setClientName}
          sources={sourceDocuments}
          onSourcesChange={setSourceDocuments}
          onAddTextSource={handleAddTextSource}
          onUploadSources={handleUploadSources}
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

function ClientLinkLoadingScreen() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-xl items-center px-4">
      <p role="status" className="rounded-2xl border border-edge bg-card p-5 text-sm text-muted">Loading the saved review for this client reply…</p>
    </main>
  );
}

function ClientLinkErrorScreen({ message, onReturn }: { message: string; onReturn: () => void }) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-xl flex-col justify-center px-4" data-testid="client-link-error">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">BriefReady client link</p>
      <h1 className="mt-2 text-2xl font-bold text-paper">This link needs a fresh copy</h1>
      <p role="alert" className="mt-3 rounded-2xl border border-warn/35 bg-warn/[0.06] p-4 text-sm leading-6 text-muted">{message}</p>
      <Button type="button" variant="secondary" onClick={onReturn} className="mt-4 self-start">Return to BriefReady</Button>
    </main>
  );
}

function ClientReplyMissingScreen({ hasSavedReview, onReturn }: { hasSavedReview: boolean; onReturn: () => void }) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-xl flex-col justify-center px-4" data-testid="client-reply-not-found">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">BriefReady client reply</p>
      <h1 className="mt-2 text-2xl font-bold text-paper">This reply needs its saved review</h1>
      <p className="mt-3 rounded-2xl border border-warn/35 bg-warn/[0.06] p-4 text-sm leading-6 text-muted">
        {hasSavedReview
          ? 'This reply belongs to a different review. Open it in the browser where you created that review, or paste it into that review’s Questions tab.'
          : 'This review isn’t saved in this browser. Open the reply link in the browser where you created the review, or paste it into that review’s Questions tab.'}
      </p>
      <Button type="button" variant="secondary" onClick={onReturn} className="mt-4 self-start">Return to BriefReady</Button>
    </main>
  );
}
