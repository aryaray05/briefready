import type {
  AnalysisResult,
  BriefField,
  ChecklistItem,
  FieldKey,
  FieldState,
  QuestionItem,
  QuestionPriority,
} from './types';
import { FIELD_KEYS } from './types';
import { TO_BE_CONFIRMED } from './values';

export type CopyKind = 'brief' | 'checklist' | 'questions' | 'pack';

export const COPY_CONFIRM: Record<CopyKind, string> = {
  brief: 'Draft brief',
  checklist: 'Checklist',
  questions: 'Client questions',
  pack: 'Hand-off pack',
};

export interface EditableField extends BriefField {
  /** State decided by the analysis, kept so edits can be compared / reset. */
  originalState: FieldState;
  /** Value derived by the analysis, kept so edits can be compared / reset. */
  originalValue: string;
  /** Text typed for an Unclear / Missing field — applied only when the user presses Confirm. */
  draft?: string;
}

export const STATE_LABEL: Record<FieldState, string> = {
  confirmed: 'Confirmed',
  unclear: 'Unclear',
  missing: 'Missing',
};

export const PRIORITY_LABEL: Record<QuestionPriority, string> = {
  high: 'High impact',
  medium: 'Medium impact',
  low: 'Low impact',
};

export function toEditableFields(fields: BriefField[]): EditableField[] {
  return fields.map((f) => ({ ...f, originalState: f.state, originalValue: f.value }));
}

export function isFieldEdited(field: Pick<EditableField, 'state' | 'value' | 'originalState' | 'originalValue'>): boolean {
  return field.state !== field.originalState || field.value !== field.originalValue;
}

export function editFieldValue(field: EditableField, value: string): EditableField {
  return { ...field, value, draft: undefined };
}

/** Text shown in an Unclear / Missing field's input: the draft, or preserved confirmed text. */
export function draftValueOf(field: Pick<EditableField, 'value' | 'draft'>): string {
  if (field.draft !== undefined) return field.draft;
  return field.value === TO_BE_CONFIRMED ? '' : field.value;
}

/** Typing a draft never changes the label or value — only Confirm applies it. */
export function editFieldDraft(field: EditableField, draft: string): EditableField {
  return { ...field, draft };
}

/** Apply the typed draft (or preserved text) and mark the field Confirmed. */
export function confirmField(field: EditableField): EditableField {
  return { ...field, state: 'confirmed', value: draftValueOf(field), draft: undefined };
}

/**
 * Apply a manual label change. Typed text is never erased:
 *  - Switching to Confirmed applies the typed draft (or opens an empty value).
 *  - Switching to Unclear / Missing keeps a confirmed value as the visible draft.
 */
export function editFieldState(field: EditableField, state: FieldState): EditableField {
  if (state === 'confirmed') {
    return { ...field, state, value: draftValueOf(field), draft: undefined };
  }
  if (field.state === 'confirmed' && field.value !== TO_BE_CONFIRMED) {
    return { ...field, state, draft: field.draft ?? field.value };
  }
  return { ...field, state };
}

export function resetField(field: EditableField): EditableField {
  return { ...field, state: field.originalState, value: field.originalValue, draft: undefined };
}

export function explainField(field: EditableField): string {
  if (!isFieldEdited(field)) return field.why;
  const parts: string[] = [];
  if (field.state !== field.originalState) {
    parts.push(`You changed the label from ${STATE_LABEL[field.originalState]} to ${STATE_LABEL[field.state]}.`);
  }
  if (field.value !== field.originalValue) {
    parts.push('You edited the value.');
  }
  if (field.state === 'confirmed') {
    const hasConfirmed = field.evidence.some((e) => e.state === 'confirmed');
    if (!hasConfirmed) parts.push('No confirmed quote backs this yet.');
  }
  if (parts.length === 0) parts.push(field.why);
  return parts.join(' ');
}

export function countStates(fields: Pick<BriefField, 'state'>[]): { confirmed: number; unclear: number; missing: number } {
  return {
    confirmed: fields.filter((f) => f.state === 'confirmed').length,
    unclear: fields.filter((f) => f.state === 'unclear').length,
    missing: fields.filter((f) => f.state === 'missing').length,
  };
}

/* ------------------------------------------------------------------ */
/* Checklist                                                           */
/* ------------------------------------------------------------------ */

export function checklistTextForField(field: Pick<BriefField, 'state' | 'label' | 'value'>): string {
  if (field.state === 'confirmed') {
    return `${field.label}: ${field.value.trim() || TO_BE_CONFIRMED}`;
  }
  return `Confirm ${field.label.toLowerCase()} — ${field.state === 'unclear' ? 'needs clarification' : 'not mentioned'}`;
}

export function initChecklist(fields: BriefField[]): ChecklistItem[] {
  return fields.map((f) => ({
    id: `auto-${f.key}`,
    text: checklistTextForField(f),
    checked: false,
    fieldKey: f.key,
  }));
}

/**
 * Keep auto-generated checklist rows in step with edited brief fields.
 * Rows the user typed over or added themselves are left untouched.
 */
export function syncChecklist(items: ChecklistItem[], prevFields: EditableField[], nextFields: EditableField[]): ChecklistItem[] {
  const changed = new Map<FieldKey, EditableField>();
  for (const next of nextFields) {
    const prev = prevFields.find((f) => f.key === next.key);
    if (prev && (prev.state !== next.state || prev.value !== next.value)) {
      changed.set(next.key, next);
    }
  }
  if (changed.size === 0) return items;
  return items.map((item) => {
    if (!item.fieldKey || item.custom || item.edited) return item;
    const nextField = changed.get(item.fieldKey);
    if (!nextField) return item;
    return { ...item, text: checklistTextForField(nextField) };
  });
}

/* ------------------------------------------------------------------ */
/* Questions                                                           */
/* ------------------------------------------------------------------ */

export function initQuestions(fields: BriefField[]): QuestionItem[] {
  return fields
    .filter((f) => f.question.trim().length > 0)
    .slice()
    .sort((a, b) => a.questionRank - b.questionRank)
    .map((f) => ({
      id: `auto-q-${f.key}`,
      fieldKey: f.key,
      fieldLabel: f.label,
      text: f.question,
      originalText: f.question,
      edited: false,
      score: f.questionScore,
      impact: f.impact,
      priority: f.questionPriority,
    }));
}

export function editQuestionText(item: QuestionItem, text: string): QuestionItem {
  return { ...item, text, edited: text.trim() !== item.originalText.trim() };
}

/**
 * Question sync state:
 *  - `questions` are the visible questions (list, count and every copy action).
 *  - `archivedQuestions` keep auto questions hidden because their field became
 *    Confirmed, so edited wording can come back if the field is reopened.
 *  - `deletedQuestionKeys` remember auto questions the user removed for good.
 */
export interface QuestionSyncState {
  questions: QuestionItem[];
  archivedQuestions: QuestionItem[];
  deletedQuestionKeys: FieldKey[];
}

export function initQuestionState(fields: BriefField[]): QuestionSyncState {
  return { questions: initQuestions(fields), archivedQuestions: [], deletedQuestionKeys: [] };
}

/** Build the auto question for a field from its analysis question or its defaultQuestion. */
export function questionFromField(field: Pick<EditableField, 'key' | 'label' | 'question' | 'defaultQuestion' | 'questionScore' | 'questionPriority' | 'impact'>): QuestionItem | null {
  const text = (field.question.trim() || field.defaultQuestion.trim());
  if (!text) return null;
  return {
    id: `auto-q-${field.key}`,
    fieldKey: field.key,
    fieldLabel: field.label,
    text,
    originalText: text,
    edited: false,
    score: field.questionScore,
    impact: field.impact,
    priority: field.questionPriority,
  };
}

const FIELD_ORDER = new Map<FieldKey, number>(FIELD_KEYS.map((key, index) => [key, index]));

/** Auto questions keep their impact order; custom questions stay at the end. */
function sortQuestions(items: QuestionItem[], fields: Pick<EditableField, 'key' | 'questionRank'>[]): QuestionItem[] {
  const rankByField = new Map(fields.map((f) => [f.key, f.questionRank]));
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const aCustom = Boolean(a.item.custom || !a.item.fieldKey);
      const bCustom = Boolean(b.item.custom || !b.item.fieldKey);
      if (aCustom !== bCustom) return aCustom ? 1 : -1;
      if (!aCustom) {
        const rankOf = (key: FieldKey) => {
          const rank = rankByField.get(key) ?? 0;
          return rank > 0 ? rank : 1000 + (FIELD_ORDER.get(key) ?? 0);
        };
        const diff = rankOf(a.item.fieldKey!) - rankOf(b.item.fieldKey!);
        if (diff !== 0) return diff;
      }
      return a.index - b.index;
    })
    .map((entry) => entry.item);
}

/**
 * Keep the question list in step with the edited brief fields:
 *  - a Confirmed field removes its auto question (kept in the archive),
 *  - an Unclear / Missing field restores the archived question (edited wording intact)
 *    or creates one from the field's question / defaultQuestion,
 *  - custom questions are never touched,
 *  - a question the user deleted is never recreated.
 */
export function syncQuestions(state: QuestionSyncState, fields: EditableField[]): QuestionSyncState {
  let questions = state.questions;
  let archived = state.archivedQuestions;
  const deleted = state.deletedQuestionKeys;

  for (const field of fields) {
    const key = field.key;
    const autoIndex = questions.findIndex((q) => !q.custom && q.fieldKey === key);

    if (field.state === 'confirmed') {
      if (autoIndex >= 0) {
        const removed = questions[autoIndex];
        questions = [...questions.slice(0, autoIndex), ...questions.slice(autoIndex + 1)];
        archived = [...archived.filter((q) => q.fieldKey !== key), removed];
      }
    } else if (!deleted.includes(key) && autoIndex < 0) {
      const fromArchive = archived.find((q) => q.fieldKey === key);
      const restored = fromArchive ?? questionFromField(field);
      if (restored) {
        questions = [...questions, restored];
        archived = archived.filter((q) => q.fieldKey !== key);
      }
    }
  }

  // Only Confirmed fields can hold an archived question; everything else is visible or deleted.
  archived = archived.filter((q) => {
    if (!q.fieldKey || deleted.includes(q.fieldKey)) return false;
    return fields.find((f) => f.key === q.fieldKey)?.state === 'confirmed';
  });

  return {
    questions: sortQuestions(questions, fields),
    archivedQuestions: archived,
    deletedQuestionKeys: deleted,
  };
}

/**
 * Reconcile the visible list after the Questions tab edits, adds or removes items.
 * Removing an auto question marks its field as deleted for good and drops any archived copy.
 */
export function applyQuestionChanges(state: QuestionSyncState, nextVisible: QuestionItem[]): QuestionSyncState {
  const nextIds = new Set(nextVisible.map((q) => q.id));
  const removed = state.questions.filter((q) => !nextIds.has(q.id));
  let deleted = state.deletedQuestionKeys;
  let archived = state.archivedQuestions;

  for (const item of removed) {
    if (item.custom || !item.fieldKey) continue;
    const key = item.fieldKey;
    if (!deleted.includes(key)) deleted = [...deleted, key];
    archived = archived.filter((q) => q.fieldKey !== key);
  }

  return {
    ...state,
    questions: nextVisible,
    archivedQuestions: archived,
    deletedQuestionKeys: deleted,
  };
}

export function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/* ------------------------------------------------------------------ */
/* Copy-ready exports                                                  */
/* ------------------------------------------------------------------ */

export interface BriefGroup {
  state: FieldState;
  title: string;
  fields: EditableField[];
}

/** Brief sections, in the order they are shown on screen and in copied text. */
export const BRIEF_GROUPS: { state: FieldState; title: string }[] = [
  { state: 'confirmed', title: 'Confirmed requirements' },
  { state: 'unclear', title: 'Unclear wording' },
  { state: 'missing', title: 'Decisions still missing' },
];

export function groupFields(fields: EditableField[]): BriefGroup[] {
  return BRIEF_GROUPS.map((group) => ({
    state: group.state,
    title: group.title,
    fields: fields.filter((field) => field.state === group.state),
  }));
}

/** The clean value shown in the client brief: only Confirmed fields carry a value. */
export function briefValueOf(field: Pick<EditableField, 'state' | 'value'>): string {
  if (field.state !== 'confirmed') return TO_BE_CONFIRMED;
  return field.value.replace(/\s+/g, ' ').trim() || TO_BE_CONFIRMED;
}

/** Verbatim client quote(s) for a Confirmed or Unclear field — never for Missing fields. */
export function clientQuotesForField(field: Pick<EditableField, 'state' | 'evidence'>): string[] {
  if (field.state === 'missing') return [];
  const matching = field.evidence.filter((ev) => ev.state === field.state).map((ev) => ev.quote);
  const chosen = matching.length > 0 ? matching : field.evidence.map((ev) => ev.quote);
  return Array.from(
    new Set(chosen.map((quote) => quote.replace(/\s+/g, ' ').trim()).filter(Boolean))
  );
}

/**
 * Clean, client-sendable brief:
 *  - fields grouped under Confirmed requirements / Unclear wording / Decisions still missing,
 *  - one "Label: value" line per field,
 *  - the client's verbatim quote for Confirmed and Unclear items,
 *  - the original request quoted at the end.
 * No "Why:" lines, internal reasons, scores or edited markers.
 */
export function buildBriefText(fields: EditableField[], originalText = ''): string {
  const lines: string[] = ['DRAFT BRIEF', ''];

  for (const group of groupFields(fields)) {
    lines.push(group.title);
    if (group.fields.length === 0) {
      lines.push('(none)');
    } else {
      for (const field of group.fields) {
        lines.push(`${field.label}: ${briefValueOf(field)}`);
        if (field.state !== 'missing') {
          for (const quote of clientQuotesForField(field)) {
            lines.push(`Client quote: "${quote}"`);
          }
        }
      }
    }
    lines.push('');
  }

  const original = originalText.trim();
  if (original) {
    lines.push('Original request:', `"${original}"`);
  }

  return `${lines.join('\n').trim()}\n`;
}

export function buildChecklistText(items: ChecklistItem[]): string {
  const done = items.filter((i) => i.checked).length;
  return [`DELIVERY CHECKLIST (${done}/${items.length} done)`, ...items.map((i) => `[${i.checked ? 'x' : ' '}] ${i.text}`)].join('\n') + '\n';
}

export function buildQuestionsText(items: QuestionItem[]): string {
  if (items.length === 0) {
    return 'No open questions — every field has direct evidence in the request.\n';
  }
  return ['A few questions before we start (ordered by impact):', ...items.map((q, i) => `${i + 1}. ${q.text}`)].join('\n') + '\n';
}

export interface HandoffPackInput {
  fields: EditableField[];
  checklist: ChecklistItem[];
  questions: QuestionItem[];
  originalText: string;
}

export function buildHandoffPack(input: HandoffPackInput): string {
  return [
    'BRIEFREADY — HAND-OFF PACK',
    '',
    '1. DRAFT BRIEF',
    '==============',
    buildBriefText(input.fields, input.originalText).trim(),
    '',
    '2. DELIVERY CHECKLIST',
    '=====================',
    buildChecklistText(input.checklist).trim(),
    '',
    '3. CLIENT QUESTIONS',
    '===================',
    buildQuestionsText(input.questions).trim(),
    '',
  ].join('\n');
}

/**
 * Runtime guard for the /api/analyze response. The browser never trusts the
 * payload shape blindly — a malformed response becomes a friendly error.
 */
export function isAnalysisResult(value: unknown): value is AnalysisResult {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  if (v.version !== 1 || typeof v.originalText !== 'string') return false;
  if (!Array.isArray(v.fields) || v.fields.length !== FIELD_KEYS.length) return false;
  if (!Array.isArray(v.flaggedTerms)) return false;
  if (v.engine !== 'gemini+rules' && v.engine !== 'rules-only') return false;
  if (typeof v.model !== 'string' && v.model !== null && v.model !== undefined) return false;
  if (typeof v.fallbackReason !== 'string' && v.fallbackReason !== null && v.fallbackReason !== undefined) {
    return false;
  }
  if (!v.counts || typeof v.counts !== 'object') return false;
  if (!v.stats || typeof v.stats !== 'object') return false;

  const states = new Set<string>(['confirmed', 'unclear', 'missing']);
  const evidenceStates = new Set<string>(['confirmed', 'unclear']);
  const validKeys = new Set<string>(FIELD_KEYS);
  const seen = new Set<string>();

  for (const raw of v.fields) {
    if (!raw || typeof raw !== 'object') return false;
    const f = raw as Record<string, unknown>;
    if (typeof f.key !== 'string' || !validKeys.has(f.key) || seen.has(f.key)) return false;
    seen.add(f.key);
    if (typeof f.label !== 'string' || typeof f.hint !== 'string' || typeof f.impact !== 'string') return false;
    if (typeof f.weight !== 'number' || typeof f.state !== 'string' || !states.has(f.state)) return false;
    if (typeof f.value !== 'string' || typeof f.why !== 'string' || typeof f.question !== 'string') return false;
    if (typeof f.defaultQuestion !== 'string') return false;
    if (typeof f.questionScore !== 'number' || typeof f.questionRank !== 'number') return false;
    if (typeof f.questionPriority !== 'string') return false;
    if (!Array.isArray(f.evidence)) return false;
    for (const rawEv of f.evidence) {
      if (!rawEv || typeof rawEv !== 'object') return false;
      const e = rawEv as Record<string, unknown>;
      if (typeof e.id !== 'string' || typeof e.quote !== 'string' || typeof e.sentence !== 'string') return false;
      if (typeof e.reason !== 'string' || typeof e.value !== 'string') return false;
      if (typeof e.start !== 'number' || typeof e.end !== 'number') return false;
      if (typeof e.state !== 'string' || !evidenceStates.has(e.state)) return false;
      if (e.source !== 'ai' && e.source !== 'rules') return false;
      if (!Array.isArray(e.flags)) return false;
    }
  }
  if (seen.size !== FIELD_KEYS.length) return false;

  for (const raw of v.flaggedTerms) {
    if (!raw || typeof raw !== 'object') return false;
    const t = raw as Record<string, unknown>;
    if (typeof t.term !== 'string' || typeof t.kind !== 'string' || typeof t.note !== 'string') return false;
    if (typeof t.start !== 'number' || typeof t.end !== 'number') return false;
  }
  return true;
}
