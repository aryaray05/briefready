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
  return { ...field, value };
}

/**
 * Apply a manual label change.
 *  - Switching to Confirmed clears the placeholder so the user can type the fact.
 *  - Switching to Unclear / Missing always writes "To be confirmed".
 */
export function editFieldState(field: EditableField, state: FieldState): EditableField {
  if (state === 'confirmed') {
    const value = field.value === TO_BE_CONFIRMED ? '' : field.value;
    return { ...field, state, value };
  }
  return { ...field, state, value: TO_BE_CONFIRMED };
}

export function resetField(field: EditableField): EditableField {
  return { ...field, state: field.originalState, value: field.originalValue };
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

export function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/* ------------------------------------------------------------------ */
/* Copy-ready exports                                                  */
/* ------------------------------------------------------------------ */

export function buildBriefText(fields: EditableField[]): string {
  const counts = countStates(fields);
  const lines: string[] = [
    'DRAFT BRIEF',
    `Status: ${counts.confirmed} confirmed · ${counts.unclear} unclear · ${counts.missing} missing`,
    '',
  ];
  for (const field of fields) {
    lines.push(`${field.label.toUpperCase()} — ${STATE_LABEL[field.state]}${isFieldEdited(field) ? ' [Edited by you]' : ''}`);
    lines.push(field.value.trim() || TO_BE_CONFIRMED);
    lines.push(`Why: ${explainField(field)}`);
    if (field.evidence.length > 0) {
      lines.push('Evidence:');
      for (const ev of field.evidence) {
        lines.push(
          `- "${ev.quote}" (${ev.state === 'confirmed' ? 'confirmed' : 'unclear'}${ev.source === 'ai' ? ', AI-proposed quote' : ''}) — ${ev.reason}`
        );
      }
    }
    lines.push('');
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
    'The model suggests. Our code decides.',
    '',
    '1. DRAFT BRIEF',
    '==============',
    buildBriefText(input.fields).trim(),
    '',
    '2. DELIVERY CHECKLIST',
    '=====================',
    buildChecklistText(input.checklist).trim(),
    '',
    '3. CLIENT QUESTIONS',
    '===================',
    buildQuestionsText(input.questions).trim(),
    '',
    '4. ORIGINAL REQUEST (quoted)',
    '=============================',
    input.originalText.trim(),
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
