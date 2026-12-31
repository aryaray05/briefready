import { describe, expect, it } from 'vitest';
import { analyzeRequest } from '../lib/analyzer';
import type { FieldKey, FieldState } from '../lib/types';
import {
  applyQuestionChanges,
  buildHandoffPack,
  buildQuestionsText,
  confirmField,
  countStates,
  draftValueOf,
  editFieldDraft,
  editFieldState,
  editFieldValue,
  initQuestionState,
  isFieldEdited,
  resetField,
  syncQuestions,
  toEditableFields,
  type EditableField,
  type QuestionSyncState,
} from '../lib/workspace';
import { TO_BE_CONFIRMED } from '../lib/values';

const TEST_NOW = '2026-12-31T12:00:00Z';
const BAKERY =
  "Hi! We need a modern website for our bakery. It should feel simple and premium, with online ordering maybe. We need it live ASAP — we'll send the photos and logo.";

function setup(text = BAKERY) {
  const res = analyzeRequest(text, { now: TEST_NOW });
  const fields = toEditableFields(res.fields);
  const qs: QuestionSyncState = initQuestionState(res.fields);
  return { res, fields, qs };
}

function setState(fields: EditableField[], key: FieldKey, state: FieldState): EditableField[] {
  return fields.map((f) => (f.key === key ? editFieldState(f, state) : f));
}

function withFields(qs: QuestionSyncState, fields: EditableField[]): QuestionSyncState {
  return syncQuestions(qs, fields);
}

function autoKeys(qs: QuestionSyncState): (FieldKey | null)[] {
  return qs.questions.filter((q) => !q.custom).map((q) => q.fieldKey);
}

describe('Task 3 — client questions follow field edits', () => {
  it('starts with a question for every unresolved field and none for Confirmed fields', () => {
    const { fields, qs } = setup();
    expect(qs.questions).toHaveLength(7);
    expect(autoKeys(qs)).not.toContain('deliverable');
    expect(autoKeys(qs)).not.toContain('content');
    expect(autoKeys(qs)).toContain('pages');
    expect(autoKeys(qs)).toContain('deadline');
    expect(qs.questions.every((q) => q.text.trim().length > 0)).toBe(true);
  });

  it('confirming a field removes its question from the list, the count, copied questions and the hand-off pack', () => {
    const { fields, res, qs } = setup();
    const pagesQuestion = qs.questions.find((q) => q.fieldKey === 'pages')!.text;
    const nextFields = setState(fields, 'pages', 'confirmed');
    const next = withFields(qs, nextFields);

    expect(next.questions).toHaveLength(6);
    expect(autoKeys(next)).not.toContain('pages');
    expect(next.questions.some((q) => q.text === pagesQuestion)).toBe(false);

    const questionsCopy = buildQuestionsText(next.questions);
    expect(questionsCopy).not.toContain(pagesQuestion);
    expect(questionsCopy).toContain('6. ');

    const pack = buildHandoffPack({
      fields: nextFields,
      checklist: [],
      questions: next.questions,
      originalText: res.originalText,
    });
    expect(pack).not.toContain(pagesQuestion);
  });

  it('marking a field Unclear or Missing brings its original question back', () => {
    const { fields, qs } = setup();
    const pagesQuestion = qs.questions.find((q) => q.fieldKey === 'pages')!.text;

    const confirmed = setState(fields, 'pages', 'confirmed');
    const afterConfirm = withFields(qs, confirmed);
    expect(autoKeys(afterConfirm)).not.toContain('pages');

    const backToUnclear = setState(confirmed, 'pages', 'unclear');
    const afterUnclear = withFields(afterConfirm, backToUnclear);
    expect(afterUnclear.questions).toHaveLength(7);
    expect(afterUnclear.questions.find((q) => q.fieldKey === 'pages')?.text).toBe(pagesQuestion);

    const backToMissing = setState(backToUnclear, 'pages', 'missing');
    const afterMissing = withFields(afterUnclear, backToMissing);
    expect(afterMissing.questions.find((q) => q.fieldKey === 'pages')?.text).toBe(pagesQuestion);
  });

  it('keeps edited wording when a question is removed by Confirmed and later restored', () => {
    const { fields, qs } = setup();
    const editedText = 'How many pages exactly, and what is on each one?';
    const edited = applyQuestionChanges(
      qs,
      qs.questions.map((q) => (q.fieldKey === 'pages' ? { ...q, text: editedText, edited: true } : q))
    );
    expect(edited.questions.find((q) => q.fieldKey === 'pages')?.text).toBe(editedText);

    const confirmed = setState(fields, 'pages', 'confirmed');
    const afterConfirm = withFields(edited, confirmed);
    expect(autoKeys(afterConfirm)).not.toContain('pages');

    const restored = withFields(afterConfirm, setState(confirmed, 'pages', 'unclear'));
    const restoredPages = restored.questions.find((q) => q.fieldKey === 'pages');
    expect(restoredPages?.text).toBe(editedText);
    expect(restoredPages?.edited).toBe(true);
  });

  it('creates a question from defaultQuestion when a field originally Confirmed becomes Unclear', () => {
    const { fields, qs } = setup();
    const deliverable = fields.find((f) => f.key === 'deliverable')!;
    expect(deliverable.question).toBe('');
    expect(deliverable.defaultQuestion.length).toBeGreaterThan(0);

    const nextFields = setState(fields, 'deliverable', 'unclear');
    const next = withFields(qs, nextFields);
    expect(next.questions).toHaveLength(8);
    const created = next.questions.find((q) => q.fieldKey === 'deliverable');
    expect(created).toBeDefined();
    expect(created!.id).toBe('auto-q-deliverable');
    expect(created!.text).toBe(deliverable.defaultQuestion);
    expect(buildQuestionsText(next.questions)).toContain(deliverable.defaultQuestion);

    // Marking it Missing keeps the same question.
    const missing = withFields(next, setState(nextFields, 'deliverable', 'missing'));
    expect(missing.questions.find((q) => q.fieldKey === 'deliverable')?.text).toBe(deliverable.defaultQuestion);
  });

  it('keeps custom questions and custom wording when field labels change', () => {
    const { fields, qs } = setup();
    const withCustom = applyQuestionChanges(qs, [
      ...qs.questions,
      {
        id: 'q-custom-1',
        fieldKey: null,
        fieldLabel: 'Custom question',
        text: 'Do you already have a domain name?',
        originalText: 'Do you already have a domain name?',
        edited: false,
        custom: true,
        score: 0,
        impact: 'Added by you',
        priority: 'low',
      },
    ]);
    const confirmed = setState(fields, 'pages', 'confirmed');
    const confirmed2 = setState(confirmed, 'deadline', 'confirmed');
    const next = withFields(withCustom, confirmed2);
    const custom = next.questions.find((q) => q.id === 'q-custom-1');
    expect(custom?.text).toBe('Do you already have a domain name?');
    expect(custom?.custom).toBe(true);
    expect(autoKeys(next)).not.toContain('pages');
    expect(autoKeys(next)).not.toContain('deadline');
  });

  it('a deleted question stays deleted across later field edits and resets', () => {
    const { fields, qs } = setup();
    const featuresQuestion = qs.questions.find((q) => q.fieldKey === 'features')!.text;

    const afterDelete = applyQuestionChanges(
      qs,
      qs.questions.filter((q) => q.fieldKey !== 'features')
    );
    expect(autoKeys(afterDelete)).not.toContain('features');

    const confirmed = setState(fields, 'features', 'confirmed');
    const afterConfirm = withFields(afterDelete, confirmed);
    expect(autoKeys(afterConfirm)).not.toContain('features');

    const backToUnclear = setState(confirmed, 'features', 'unclear');
    const afterUnclear = withFields(afterConfirm, backToUnclear);
    expect(autoKeys(afterUnclear)).not.toContain('features');
    expect(afterUnclear.questions.some((q) => q.text === featuresQuestion)).toBe(false);

    // Reset back to the analysis state also leaves it deleted.
    const reset = withFields(afterUnclear, fields);
    expect(autoKeys(reset)).not.toContain('features');
  });
});

describe('Task 4 — Unclear and Missing fields use a draft input + Confirm', () => {
  it('typing a draft changes nothing until Confirm, then applies the value and label', () => {
    const { fields } = setup();
    const pages = fields.find((f) => f.key === 'pages')!;
    expect(pages.state).toBe('missing');
    expect(pages.value).toBe(TO_BE_CONFIRMED);

    const typed = editFieldDraft(pages, '5 pages: Home, Menu, About, Contact, Order online');
    expect(typed.state).toBe('missing');
    expect(typed.value).toBe(TO_BE_CONFIRMED);
    expect(draftValueOf(typed)).toBe('5 pages: Home, Menu, About, Contact, Order online');
    expect(isFieldEdited(typed)).toBe(false);
    expect(countStates([typed])).toEqual({ confirmed: 0, unclear: 0, missing: 1 });

    const confirmed = confirmField(typed);
    expect(confirmed.state).toBe('confirmed');
    expect(confirmed.value).toBe('5 pages: Home, Menu, About, Contact, Order online');
    expect(confirmed.draft).toBeUndefined();
    expect(draftValueOf(confirmed)).toBe('5 pages: Home, Menu, About, Contact, Order online');
    expect(isFieldEdited(confirmed)).toBe(true);
    expect(countStates([confirmed])).toEqual({ confirmed: 1, unclear: 0, missing: 0 });
  });

  it('typing a draft on an Unclear field leaves it Unclear until Confirm', () => {
    const { fields } = setup();
    const features = fields.find((f) => f.key === 'features')!;
    expect(features.state).toBe('unclear');

    const typed = editFieldDraft(features, 'Online ordering and a contact form');
    expect(typed.state).toBe('unclear');
    expect(typed.value).toBe(TO_BE_CONFIRMED);
    expect(countStates([typed]).unclear).toBe(1);

    const confirmed = confirmField(typed);
    expect(confirmed.state).toBe('confirmed');
    expect(confirmed.value).toBe('Online ordering and a contact form');
  });

  it('changing a label never erases typed draft text (Missing → Unclear → Confirmed)', () => {
    const { fields } = setup();
    const pages = fields.find((f) => f.key === 'pages')!;
    const typed = editFieldDraft(pages, '5 pages');

    const asUnclear = editFieldState(typed, 'unclear');
    expect(asUnclear.state).toBe('unclear');
    expect(asUnclear.value).toBe(TO_BE_CONFIRMED);
    expect(draftValueOf(asUnclear)).toBe('5 pages');

    const asMissing = editFieldState(asUnclear, 'missing');
    expect(draftValueOf(asMissing)).toBe('5 pages');

    // Clicking the Confirmed label applies the typed draft rather than discarding it.
    const confirmed = editFieldState(asMissing, 'confirmed');
    expect(confirmed.state).toBe('confirmed');
    expect(confirmed.value).toBe('5 pages');
    expect(confirmed.draft).toBeUndefined();
  });

  it('changing a Confirmed field to Unclear or Missing keeps its typed text visible and reusable', () => {
    const { fields } = setup();
    const pages = fields.find((f) => f.key === 'pages')!;
    const confirmed = confirmField(editFieldDraft(pages, '5 pages'));

    const unclear = editFieldState(confirmed, 'unclear');
    expect(unclear.state).toBe('unclear');
    expect(draftValueOf(unclear)).toBe('5 pages');

    const missing = editFieldState(unclear, 'missing');
    expect(missing.state).toBe('missing');
    expect(draftValueOf(missing)).toBe('5 pages');

    // Re-confirming applies the preserved text.
    const reconfirmed = editFieldState(missing, 'confirmed');
    expect(reconfirmed.state).toBe('confirmed');
    expect(reconfirmed.value).toBe('5 pages');

    // Editing the draft while Unclear applies only on Confirm.
    const editedDraft = editFieldDraft(unclear, '6 pages');
    expect(editedDraft.value).toBe('5 pages');
    expect(draftValueOf(editedDraft)).toBe('6 pages');
    const applied = confirmField(editedDraft);
    expect(applied.value).toBe('6 pages');
    expect(applied.state).toBe('confirmed');
  });

  it('clicking Confirmed on an empty unresolved field still opens an empty value like before', () => {
    const { fields } = setup();
    const pages = fields.find((f) => f.key === 'pages')!;
    const confirmed = editFieldState(pages, 'confirmed');
    expect(confirmed.state).toBe('confirmed');
    expect(confirmed.value).toBe('');
  });

  it('reset clears the draft and restores the analysis state and value', () => {
    const { fields } = setup();
    const pages = fields.find((f) => f.key === 'pages')!;
    const edited = confirmField(editFieldDraft(pages, '5 pages'));
    const draftedAgain = editFieldDraft(editFieldValue(edited, '6 pages'), '7 pages');
    const reset = resetField(draftedAgain);
    expect(reset.state).toBe('missing');
    expect(reset.value).toBe(TO_BE_CONFIRMED);
    expect(reset.draft).toBeUndefined();
    expect(draftValueOf(reset)).toBe('');
    expect(isFieldEdited(reset)).toBe(false);
  });
});
