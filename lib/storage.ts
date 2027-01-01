import type { AnalysisResult, ChangeLogEntry, ChecklistItem, QuestionItem } from './types';
import type { ScopeVersionSnapshot } from './scope-guard';
import { MAX_SOURCE_DOCUMENTS, isSourceDocument, type SourceDocument } from './source-documents';
import { FIELD_KEYS } from './types';
import {
  isAnalysisResult,
  isBriefField,
  isFieldEdited,
  type EditableField,
  type QuestionSyncState,
} from './workspace';

/** Key used in window.localStorage. Bump the suffix if the saved shape ever changes. */
export const STORAGE_KEY = 'briefready.review.v1';

/** The subset of the Web Storage API we need — lets tests pass an in-memory object. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface StoredWorkspace extends QuestionSyncState {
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

export interface PersistedState {
  version: 1;
  /** The current textarea text (may be a request that has not been analyzed yet). */
  text: string;
  /** The analysis the review was built from, or null while on the paste screen. */
  result: AnalysisResult | null;
  /** The editable review (fields, checklist, questions), or null when there is none. */
  workspace: StoredWorkspace | null;
  /** Additional named sources and the primary source name for the current input. */
  sourceName?: string;
  clientName?: string;
  sourceDocuments?: SourceDocument[];
}

const VALID_FIELD_KEYS = new Set<string>(FIELD_KEYS);
const FIELD_STATES = new Set<string>(['confirmed', 'unclear', 'missing']);
const PRIORITIES = new Set<string>(['high', 'medium', 'low']);

function isFieldKeyOrNull(value: unknown): value is EditableField['key'] | null {
  return value === null || (typeof value === 'string' && VALID_FIELD_KEYS.has(value));
}

function isEditableField(raw: unknown): raw is EditableField {
  if (!isBriefField(raw)) return false;
  const f = raw as unknown as Record<string, unknown>;
  if (typeof f.originalState !== 'string' || !FIELD_STATES.has(f.originalState)) return false;
  if (typeof f.originalValue !== 'string') return false;
  if (f.draft !== undefined && typeof f.draft !== 'string') return false;
  if (f.changedBy !== undefined && f.changedBy !== 'client' && f.changedBy !== 'me') return false;
  return true;
}

function isChangeLogEntry(raw: unknown): raw is ChangeLogEntry {
  if (!raw || typeof raw !== 'object') return false;
  const entry = raw as Record<string, unknown>;
  return (
    typeof entry.id === 'string' && entry.id.length <= 100 &&
    (entry.actor === 'client' || entry.actor === 'me') &&
    isFieldKeyOrNull(entry.fieldKey) &&
    typeof entry.fieldLabel === 'string' && entry.fieldLabel.length <= 80 &&
    typeof entry.from === 'string' && entry.from.length <= 400 &&
    typeof entry.to === 'string' && entry.to.length <= 400 &&
    typeof entry.at === 'string' && entry.at.length <= 40
  );
}

function isReplyDecisionMap(raw: unknown): raw is Record<string, 'accepted' | 'rejected'> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const entries = Object.entries(raw as Record<string, unknown>);
  return entries.length <= 100 && entries.every(([key, value]) => key.length <= 200 && (value === 'accepted' || value === 'rejected'));
}

function isChecklistItem(raw: unknown): raw is ChecklistItem {
  if (!raw || typeof raw !== 'object') return false;
  const item = raw as Record<string, unknown>;
  if (typeof item.id !== 'string' || typeof item.text !== 'string') return false;
  if (typeof item.checked !== 'boolean') return false;
  if (!isFieldKeyOrNull(item.fieldKey)) return false;
  if (item.custom !== undefined && typeof item.custom !== 'boolean') return false;
  if (item.edited !== undefined && typeof item.edited !== 'boolean') return false;
  return true;
}

function isScopeVersionSnapshot(raw: unknown): raw is ScopeVersionSnapshot {
  if (!raw || typeof raw !== 'object') return false;
  const snapshot = raw as Record<string, unknown>;
  if (snapshot.version !== 1 && snapshot.version !== 2) return false;
  if (typeof snapshot.createdAt !== 'string' || snapshot.createdAt.length > 40) return false;
  if (!Array.isArray(snapshot.fields) || snapshot.fields.length !== FIELD_KEYS.length) return false;
  const seen = new Set<string>();
  for (const rawField of snapshot.fields) {
    if (!rawField || typeof rawField !== 'object') return false;
    const field = rawField as Record<string, unknown>;
    if (!isFieldKeyOrNull(field.key) || field.key === null || seen.has(field.key)) return false;
    if (typeof field.label !== 'string' || field.label.length > 80) return false;
    if (typeof field.state !== 'string' || !FIELD_STATES.has(field.state)) return false;
    if (typeof field.value !== 'string' || field.value.length > 1000) return false;
    seen.add(field.key);
  }
  if (seen.size !== FIELD_KEYS.length || !Array.isArray(snapshot.changeLog) || snapshot.changeLog.length > 100) return false;
  return snapshot.changeLog.every((rawChange) => {
    if (!rawChange || typeof rawChange !== 'object') return false;
    const change = rawChange as Record<string, unknown>;
    return (change.category === 'New' || change.category === 'Changed' || change.category === 'Contradicts') &&
      isFieldKeyOrNull(change.fieldKey) && change.fieldKey !== null &&
      typeof change.fieldLabel === 'string' && change.fieldLabel.length <= 80 &&
      typeof change.quote === 'string' && change.quote.length <= 400 &&
      typeof change.before === 'string' && change.before.length <= 500 &&
      typeof change.after === 'string' && change.after.length <= 500;
  });
}

function isQuestion(raw: unknown): raw is QuestionItem {
  if (!raw || typeof raw !== 'object') return false;
  const q = raw as Record<string, unknown>;
  if (typeof q.id !== 'string' || !isFieldKeyOrNull(q.fieldKey)) return false;
  if (typeof q.text !== 'string' || typeof q.originalText !== 'string') return false;
  if (typeof q.edited !== 'boolean') return false;
  if (q.custom !== undefined && typeof q.custom !== 'boolean') return false;
  if (typeof q.score !== 'number' || typeof q.impact !== 'string') return false;
  if (typeof q.priority !== 'string' || !PRIORITIES.has(q.priority)) return false;
  if (typeof q.fieldLabel !== 'string') return false;
  return true;
}

export function isStoredWorkspace(raw: unknown): raw is StoredWorkspace {
  if (!raw || typeof raw !== 'object') return false;
  const w = raw as Record<string, unknown>;
  if (!Array.isArray(w.fields) || w.fields.length !== FIELD_KEYS.length) return false;
  const seen = new Set<string>();
  for (const rawField of w.fields) {
    if (!isEditableField(rawField)) return false;
    if (seen.has(rawField.key)) return false;
    seen.add(rawField.key);
  }
  if (!Array.isArray(w.checklist) || !w.checklist.every(isChecklistItem)) return false;
  if (!Array.isArray(w.questions) || !w.questions.every(isQuestion)) return false;
  if (!Array.isArray(w.archivedQuestions) || !w.archivedQuestions.every(isQuestion)) return false;
  if (!Array.isArray(w.deletedQuestionKeys)) return false;
  if (!w.deletedQuestionKeys.every((key) => typeof key === 'string' && VALID_FIELD_KEYS.has(key))) return false;
  if (w.clientRequestId !== undefined && (typeof w.clientRequestId !== 'string' || w.clientRequestId.length > 100)) return false;
  if (w.historyEnabled !== undefined && typeof w.historyEnabled !== 'boolean') return false;
  if (w.changeLog !== undefined && (!Array.isArray(w.changeLog) || w.changeLog.length > 100 || !w.changeLog.every(isChangeLogEntry))) return false;
  if (w.clientNotes !== undefined && (!Array.isArray(w.clientNotes) || w.clientNotes.length > 30 || !w.clientNotes.every((note) => typeof note === 'string' && note.length <= 500))) return false;
  if (w.replyDecisions !== undefined && !isReplyDecisionMap(w.replyDecisions)) return false;
  if (w.sourceSignature !== undefined && (typeof w.sourceSignature !== 'string' || w.sourceSignature.length > 100)) return false;
  if (w.scopeVersions !== undefined) {
    if (!Array.isArray(w.scopeVersions) || w.scopeVersions.length > 2 || !w.scopeVersions.every(isScopeVersionSnapshot)) return false;
    const versions = w.scopeVersions.map((version) => version.version);
    if (new Set(versions).size !== versions.length || (versions.includes(2) && !versions.includes(1))) return false;
  }
  return true;
}

/**
 * True when the user has changed anything in the review that would be lost if it were
 * replaced: field labels/values, a typed-but-unconfirmed draft, checklist ticks/edits/custom
 * rows, or question edits/custom/removed questions.
 */
export function isReviewEdited(_result: AnalysisResult, workspace: StoredWorkspace): boolean {
  if (
    workspace.fields.some(
      (field) => isFieldEdited(field) || (typeof field.draft === 'string' && field.draft.trim().length > 0)
    )
  ) {
    return true;
  }
  if (workspace.checklist.some((item) => item.checked || item.custom === true || item.edited === true)) {
    return true;
  }
  if (workspace.deletedQuestionKeys.length > 0) return true;
  if (workspace.questions.some((q) => q.custom === true || q.edited === true)) return true;
  return false;
}

export function serializePersistedState(state: PersistedState): string {
  return JSON.stringify(state);
}

/** Parse and validate saved data. Anything unexpected returns null — never throws. */
export function parsePersistedState(raw: string | null): PersistedState | null {
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  const v = data as Record<string, unknown>;
  if (v.version !== 1 || typeof v.text !== 'string') return null;
  if (v.sourceName !== undefined && (typeof v.sourceName !== 'string' || v.sourceName.length > 120)) return null;
  if (v.clientName !== undefined && (typeof v.clientName !== 'string' || v.clientName.length > 120)) return null;
  if (v.sourceDocuments !== undefined && (!Array.isArray(v.sourceDocuments) || v.sourceDocuments.length >= MAX_SOURCE_DOCUMENTS || !v.sourceDocuments.every(isSourceDocument))) return null;
  const extra = {
    ...(typeof v.sourceName === 'string' ? { sourceName: v.sourceName } : {}),
    ...(typeof v.clientName === 'string' ? { clientName: v.clientName } : {}),
    ...(Array.isArray(v.sourceDocuments) ? { sourceDocuments: v.sourceDocuments } : {}),
  };

  if (v.result === null) {
    // No analyzed review: keep the request text only.
    if (v.workspace !== null) return null;
    return { version: 1, text: v.text, result: null, workspace: null, ...extra };
  }
  if (!isAnalysisResult(v.result)) return null;
  if (!isStoredWorkspace(v.workspace)) return null;
  return { version: 1, text: v.text, result: v.result, workspace: v.workspace, ...extra };
}

function defaultStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Read the saved request/review. `undefined` uses this browser's localStorage; `null` skips storage. */
export function loadPersistedState(storage?: StorageLike | null): PersistedState | null {
  const store = storage === undefined ? defaultStorage() : storage;
  if (!store) return null;
  try {
    return parsePersistedState(store.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

/** Save the request/review. Empty state removes the entry. Storage failures are ignored. */
export function savePersistedState(state: PersistedState, storage?: StorageLike | null): void {
  const store = storage === undefined ? defaultStorage() : storage;
  if (!store) return;
  try {
    if (state.text.length === 0 && state.result === null && (state.sourceDocuments?.length ?? 0) === 0) {
      store.removeItem(STORAGE_KEY);
    } else {
      store.setItem(STORAGE_KEY, serializePersistedState(state));
    }
  } catch {
    // Storage can be full or blocked (private mode); the app keeps working in memory.
  }
}

export function clearPersistedState(storage?: StorageLike | null): void {
  const store = storage === undefined ? defaultStorage() : storage;
  if (!store) return;
  try {
    store.removeItem(STORAGE_KEY);
  } catch {
    // Nothing else to do if storage is blocked.
  }
}
