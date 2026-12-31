import { describe, expect, it } from 'vitest';
import { analyzeRequest } from '../lib/analyzer';
import type { FieldKey, FieldState } from '../lib/types';
import {
  SHARE_GREETING,
  applyQuestionChanges,
  buildBriefText,
  buildChecklistText,
  buildEmailShareUrl,
  buildHandoffPack,
  buildQuestionsText,
  buildShareMessage,
  buildWhatsAppShareUrl,
  confirmField,
  countStates,
  draftValueOf,
  editFieldDraft,
  editFieldState,
  editFieldValue,
  initChecklist,
  initQuestionState,
  isFieldEdited,
  quoteVerdict,
  resetField,
  syncChecklist,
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

describe('Task 5 — grouped brief and clean client-sendable copy', () => {
  it('groups fields under the three exact headings in order and ends with the quoted original request', () => {
    const { fields, res } = setup();
    const brief = buildBriefText(fields, res.originalText);
    const iConfirmed = brief.indexOf('Confirmed requirements');
    const iUnclear = brief.indexOf('Unclear wording');
    const iMissing = brief.indexOf('Decisions still missing');
    const iOriginal = brief.indexOf('Original request');
    expect(iConfirmed).toBeGreaterThanOrEqual(0);
    expect(iUnclear).toBeGreaterThan(iConfirmed);
    expect(iMissing).toBeGreaterThan(iUnclear);
    expect(iOriginal).toBeGreaterThan(iMissing);
    expect(brief.trimEnd().endsWith(`"${res.originalText.trim()}"`)).toBe(true);
  });

  it('writes exactly one "Label: value" line per field, with client quotes only for confirmed/unclear items', () => {
    const { fields, res } = setup();
    const brief = buildBriefText(fields, res.originalText);
    const lines = brief.split('\n');
    for (const f of fields) {
      expect(lines.filter((line) => line.startsWith(`${f.label}: `))).toHaveLength(1);
    }

    const confirmedBlock = brief.slice(
      brief.indexOf('Confirmed requirements'),
      brief.indexOf('Unclear wording')
    );
    const unclearBlock = brief.slice(brief.indexOf('Unclear wording'), brief.indexOf('Decisions still missing'));
    const missingBlock = brief.slice(brief.indexOf('Decisions still missing'), brief.indexOf('Original request'));

    expect(confirmedBlock).toContain('Deliverable: Website');
    expect(confirmedBlock).toMatch(/Client quote: ".*website.*"/i);
    expect(confirmedBlock).toContain('Content & assets: Client supplies photos + logo');
    expect(confirmedBlock).not.toContain('Budget');

    expect(unclearBlock).toContain('Features: To be confirmed');
    expect(unclearBlock).toMatch(/Client quote: ".*online ordering.*"/i);
    expect(unclearBlock).toContain('Design direction: To be confirmed');
    expect(unclearBlock).not.toContain('Deliverable');

    expect(missingBlock).toContain('Budget: To be confirmed');
    expect(missingBlock).toContain('Pages & scope: To be confirmed');
    expect(missingBlock).not.toContain('Client quote:');
  });

  it('keeps drafts, "Why:" lines, reasons, scores and edited markers out of the copied brief', () => {
    const { fields, res } = setup();
    const shaped = fields.map((f) => {
      if (f.key === 'budget') return editFieldDraft(f, '₹40,000');
      if (f.key === 'deliverable') return editFieldState(f, 'unclear');
      if (f.key === 'pages') return confirmField(editFieldDraft(f, '5 pages'));
      return f;
    });
    const brief = buildBriefText(shaped, res.originalText);

    expect(brief).not.toContain('Why:');
    expect(brief).not.toMatch(/Hedged with|Vague |Impact score|Backed by|\[Edited by you\]|rule match|Negated with/i);
    expect(brief).not.toContain('₹40,000');
    // A drafted draft is not a confirmed fact.
    expect(brief).not.toMatch(/Budget: .*40,000/);

    // Deliverable was relabelled Unclear: it moves group, reads To be confirmed, keeps its client quote.
    const unclearBlock = brief.slice(brief.indexOf('Unclear wording'), brief.indexOf('Decisions still missing'));
    expect(unclearBlock).toContain('Deliverable: To be confirmed');
    expect(unclearBlock).toMatch(/Client quote: ".*website.*"/i);
    expect(brief).not.toMatch(/Deliverable: Website/);

    // The confirmed pages value is written as one clean line.
    const confirmedBlock = brief.slice(
      brief.indexOf('Confirmed requirements'),
      brief.indexOf('Unclear wording')
    );
    expect(confirmedBlock).toContain('Pages & scope: 5 pages');
    expect(confirmedBlock).not.toContain('Client quote: "5 pages"');
  });

  it('full pack = clean brief + checklist + questions (no separate fourth section, no Why lines)', () => {
    const { fields, res } = setup();
    const checklist = initChecklist(res.fields);
    const { questions } = initQuestionState(res.fields);
    const pack = buildHandoffPack({ fields, checklist, questions, originalText: res.originalText });

    expect(pack).toContain('BRIEFREADY — HAND-OFF PACK');
    expect(pack).toContain(buildBriefText(fields, res.originalText).trim());
    expect(pack).toContain(buildChecklistText(checklist).trim());
    expect(pack).toContain(buildQuestionsText(questions).trim());
    expect(pack).not.toContain('4. ORIGINAL REQUEST');
    expect(pack).not.toContain('Why:');
    expect(pack).toContain('Original request:');
    expect(pack).toContain(`"${res.originalText.trim()}"`);
  });
});

const CLEAR_STORE =
  'We need a 6-page online store for our coffee brand by 15 March 2027 with a budget of $4,500. It needs product pages, a cart and checkout, and online payments. We will send product photos and our logo. Sign-off when orders can be placed and paid for.';

const HEDGED_PAYMENTS =
  'We might need online payments. Launch ASAP. Also, maybe a blog and a contact form.';

function texts(items: { text: string }[]): string[] {
  return items.map((i) => i.text);
}

describe('Task 6 — Deliverables checklist', () => {
  it('Bakery rows are exactly: Website; Online ordering (to confirm); Photos (from client); Logo (from client)', () => {
    const res = analyzeRequest(BAKERY, { now: TEST_NOW });
    const items = initChecklist(res.fields);
    expect(texts(items)).toEqual([
      'Website',
      'Online ordering (to confirm)',
      'Photos (from client)',
      'Logo (from client)',
    ]);
    // No rows for budget, deadline, style, audience or sign-off.
    for (const item of items) {
      expect(item.text).not.toMatch(/budget|deadline|audience|sign-?off|definition of done|style|design/i);
    }
  });

  it('Clear store: one row per product, page, feature and asset, with no deadline/budget/sign-off rows', () => {
    const res = analyzeRequest(CLEAR_STORE, { now: TEST_NOW });
    const items = initChecklist(res.fields);
    expect(texts(items)).toEqual([
      'Online store',
      '6 pages',
      'Product pages',
      'Cart',
      'Checkout',
      'Online payments',
      'Photos (from client)',
      'Logo (from client)',
    ]);
    for (const item of items) {
      expect(item.text).not.toMatch(/budget|\$4,500|deadline|15 March|sign-?off|audience|style/i);
    }
    expect(items.every((item) => item.fieldKey !== 'budget' && item.fieldKey !== 'deadline')).toBe(true);
    expect(items.every((item) => item.fieldKey !== 'signoff' && item.fieldKey !== 'audience')).toBe(true);
  });

  it('splits lists on commas and "+", including pages typed as a list', () => {
    const { res, fields } = setup();
    const shaped = fields.map((f) => {
      if (f.key === 'deliverable') return editFieldValue(f, 'Website + Booking app');
      if (f.key === 'pages') return confirmField(editFieldDraft(f, '5 pages: Home, Menu, About, Contact + Order online'));
      if (f.key === 'features') return editFieldValue(editFieldState(f, 'confirmed'), 'Online ordering, Contact form + Blog');
      return f;
    });
    const items = initChecklist(shaped);
    expect(texts(items)).toEqual([
      'Website',
      'Booking app',
      'Home',
      'Menu',
      'About',
      'Contact',
      'Order online',
      'Online ordering',
      'Contact form',
      'Blog',
      'Photos (from client)',
      'Logo (from client)',
    ]);
    expect(res.fields.length).toBe(9);
  });

  it('marks unclear deliverables, pages and features with "(to confirm)"', () => {
    const hedged = analyzeRequest(HEDGED_PAYMENTS, { now: TEST_NOW });
    expect(texts(initChecklist(hedged.fields))).toEqual([
      'Online payments (to confirm)',
      'Blog (to confirm)',
      'Contact form (to confirm)',
    ]);

    const fitness = analyzeRequest(
      "We're thinking about a mobile app for our gym members. Maybe class booking and push notifications, but not sure yet. We'd like it launched soon and we don't have a budget range yet. We can share our logo and photos.",
      { now: TEST_NOW }
    );
    expect(texts(initChecklist(fitness.fields))).toEqual([
      'Mobile app (to confirm)',
      'Class booking (to confirm)',
      'Push notifications (to confirm)',
      'Logo (from client)',
      'Photos (from client)',
    ]);

    const conference = analyzeRequest(
      "We want a landing page for our conference. It needs a few pages maybe, plus a speaker section and sponsor logos. Launch in May. We need it cheap. We'll write the copy. Sign-off when ticket buttons work.",
      { now: TEST_NOW }
    );
    expect(texts(initChecklist(conference.fields))).toEqual([
      'Landing page',
      'A few pages (to confirm)',
      'Speaker section',
      'Sponsor logos',
      'Copy (from client)',
    ]);
  });

  it('handles client-owned, client-written and builder-written assets', () => {
    const course = analyzeRequest(
      'We need an 8-page course website for our design school, aimed at busy professionals who want to upskill. The site needs a course catalogue, checkout and student login. We already have a logo, photos and copy. It should feel modern and playful. Our budget is ₹40,000. Launch by 10 June 2027. Sign-off when students can enrol and pay.',
      { now: TEST_NOW }
    );
    expect(texts(initChecklist(course.fields))).toEqual([
      'Website',
      '8 pages',
      'Course catalogue',
      'Checkout',
      'Student login',
      'Photos (from client)',
      'Logo (from client)',
      'Copy (from client)',
    ]);

    const { res, fields } = setup();
    const builderWrites = fields.map((f) => (f.key === 'content' ? { ...f, value: 'You write the copy' } : f));
    expect(texts(initChecklist(builderWrites))).toEqual([
      'Website',
      'Online ordering (to confirm)',
      'Copy (you write)',
    ]);
    expect(res.originalText.length).toBeGreaterThan(0);

    // Unclear content quotes mention assets to confirm.
    const lawfirm = analyzeRequest(
      "We do not need an online store. We need a 5-page website for our law firm. It must not include a blog. We can't send photos or copy. Deadline is 15 January 2027. Our budget is between $2,000 and $3,000. Sign-off when contact details and privacy policy are live. Audience is small business owners.",
      { now: TEST_NOW }
    );
    expect(texts(initChecklist(lawfirm.fields))).toContain('Photos (to confirm)');
    expect(texts(initChecklist(lawfirm.fields))).toContain('Copy (to confirm)');
    expect(texts(initChecklist(lawfirm.fields))).toContain('Website');
    expect(texts(initChecklist(lawfirm.fields))).toContain('5 pages');
  });

  it('shows one row "Confirm what is being delivered" when nothing is known, replaced once something is confirmed', () => {
    const { fields } = setup();
    const nothingKnown: EditableField[] = fields.map((f) =>
      ['deliverable', 'pages', 'features', 'content'].includes(f.key)
        ? { ...f, state: 'missing' as const, value: TO_BE_CONFIRMED, evidence: [] }
        : f
    );
    const items = initChecklist(nothingKnown);
    expect(texts(items)).toEqual(['Confirm what is being delivered']);

    const withDeliverable = nothingKnown.map((f) =>
      f.key === 'deliverable' ? confirmField(editFieldDraft(f, 'Website')) : f
    );
    const synced = syncChecklist(items, nothingKnown, withDeliverable);
    expect(texts(synced)).toEqual(['Website']);
  });

  it('syncing keeps ticks, inline edits and custom rows while brief edits flow through', () => {
    const { res, fields } = setup();
    let items = initChecklist(res.fields);
    expect(texts(items)).toEqual([
      'Website',
      'Online ordering (to confirm)',
      'Photos (from client)',
      'Logo (from client)',
    ]);

    items = items.map((item) => {
      if (item.id === 'auto-deliverable-0') return { ...item, checked: true };
      if (item.id === 'auto-content-0') return { ...item, text: 'Photos (we will shoot)', edited: true };
      return item;
    });
    items = [
      ...items,
      { id: 'chk-custom-1', text: 'Send welcome email', checked: false, fieldKey: null, custom: true },
    ];

    // Confirm Features in the brief: unclear feature row is replaced by the confirmed list.
    const next = fields.map((f) =>
      f.key === 'features' ? editFieldValue(editFieldState(f, 'confirmed'), 'Online ordering, Contact form') : f
    );
    let synced = syncChecklist(items, fields, next);
    expect(texts(synced)).toEqual([
      'Website',
      'Online ordering',
      'Contact form',
      'Photos (we will shoot)',
      'Logo (from client)',
      'Send welcome email',
    ]);
    expect(synced.find((i) => i.id === 'auto-deliverable-0')?.checked).toBe(true);
    expect(synced.find((i) => i.id === 'auto-content-0')?.edited).toBe(true);
    expect(synced.find((i) => i.id === 'auto-content-0')?.text).toBe('Photos (we will shoot)');
    expect(synced.find((i) => i.id === 'chk-custom-1')?.custom).toBe(true);
    expect(synced.at(-1)?.id).toBe('chk-custom-1');

    // Confirm Pages: each page becomes a row, inserted before features.
    const next2 = next.map((f) =>
      f.key === 'pages' ? confirmField(editFieldDraft(f, 'Home, Menu, About')) : f
    );
    synced = syncChecklist(synced, next, next2);
    expect(texts(synced)).toEqual([
      'Website',
      'Home',
      'Menu',
      'About',
      'Online ordering',
      'Contact form',
      'Photos (we will shoot)',
      'Logo (from client)',
      'Send welcome email',
    ]);
    expect(synced.find((i) => i.id === 'auto-deliverable-0')?.checked).toBe(true);

    // An inline edit on an auto row survives later brief edits; new rows still flow through.
    const editedFeatures = synced.map((i) =>
      i.id === 'auto-features-0' ? { ...i, text: 'Online ordering only', edited: true, checked: true } : i
    );
    const next3 = next2.map((f) =>
      f.key === 'features' ? editFieldValue(f, 'Online ordering, Contact form, Blog') : f
    );
    const synced3 = syncChecklist(editedFeatures, next2, next3);
    expect(synced3.filter((i) => i.fieldKey === 'features').map((i) => i.text)).toEqual([
      'Online ordering only',
      'Contact form',
      'Blog',
    ]);
    expect(synced3.find((i) => i.id === 'auto-features-0')?.checked).toBe(true);
    expect(synced3.at(-1)?.id).toBe('chk-custom-1');
  });

  it('copy text is titled DELIVERABLES CHECKLIST and the full pack uses the new name', () => {
    const { res, fields } = setup();
    const items = initChecklist(res.fields).map((i) =>
      i.id === 'auto-deliverable-0' ? { ...i, checked: true } : i
    );
    const text = buildChecklistText(items);
    expect(text).toContain('DELIVERABLES CHECKLIST (1/4 done)');
    expect(text).toContain('[x] Website');
    expect(text).toContain('[ ] Online ordering (to confirm)');
    expect(text).toContain('[ ] Photos (from client)');
    expect(text).not.toContain('DELIVERY CHECKLIST');

    const pack = buildHandoffPack({
      fields,
      checklist: items,
      questions: [],
      originalText: res.originalText,
    });
    expect(pack).toContain('2. DELIVERABLES CHECKLIST');
    expect(pack).not.toContain('2. DELIVERY CHECKLIST');
  });
});

describe('Task 7 — quote verdict', () => {
  it('Bakery is Not ready to quote and names exactly the open quote fields', () => {
    const { fields } = setup();
    const verdict = quoteVerdict(fields);
    expect(verdict.ready).toBe(false);
    expect(verdict.openFields.map((f) => f.key)).toEqual(['pages', 'features', 'deadline', 'budget']);
    expect(verdict.openFields.map((f) => f.label)).toEqual([
      'Pages & scope',
      'Features',
      'Deadline',
      'Budget',
    ]);
  });

  it('Clear store is Ready to quote (Deliverable, Pages, Features, Deadline, Budget all Confirmed)', () => {
    const res = analyzeRequest(CLEAR_STORE, { now: TEST_NOW });
    const verdict = quoteVerdict(toEditableFields(res.fields));
    expect(verdict.ready).toBe(true);
    expect(verdict.openFields).toEqual([]);
  });

  it('style, content, sign-off and audience never block the verdict', () => {
    const res = analyzeRequest(CLEAR_STORE, { now: TEST_NOW });
    const fields = toEditableFields(res.fields);
    const withOnlyNonQuoteOpen = fields.map((f) =>
      ['style', 'content', 'signoff', 'audience'].includes(f.key) ? editFieldState(f, 'missing') : f
    );
    const verdict = quoteVerdict(withOnlyNonQuoteOpen);
    expect(verdict.ready).toBe(true);
    expect(verdict.openFields).toEqual([]);
  });

  it('Hedged payments names all five open quote fields and turns Ready only when every one is Confirmed', () => {
    const res = analyzeRequest(HEDGED_PAYMENTS, { now: TEST_NOW });
    const fields = toEditableFields(res.fields);
    expect(quoteVerdict(fields).ready).toBe(false);
    expect(quoteVerdict(fields).openFields.map((f) => f.label)).toEqual([
      'Deliverable',
      'Pages & scope',
      'Features',
      'Deadline',
      'Budget',
    ]);

    const answers: Partial<Record<FieldKey, string>> = {
      deliverable: 'Website',
      pages: '5 pages',
      features: 'Online payments, Blog, Contact form',
      deadline: '20 April 2027',
      budget: '₹50,000',
    };
    let next = fields;
    for (const [key, value] of Object.entries(answers) as [FieldKey, string][]) {
      expect(quoteVerdict(next).ready).toBe(false);
      next = next.map((f) =>
        f.key === key ? confirmField(editFieldDraft(editFieldState(f, 'unclear'), value)) : f
      );
    }
    const verdict = quoteVerdict(next);
    expect(verdict.ready).toBe(true);
    expect(verdict.openFields).toEqual([]);

    // Reopening any one of the five fields flips the verdict back and names it.
    const reopened = next.map((f) => (f.key === 'budget' ? editFieldState(f, 'unclear') : f));
    const back = quoteVerdict(reopened);
    expect(back.ready).toBe(false);
    expect(back.openFields.map((f) => f.label)).toEqual(['Budget']);
  });
});

describe('Task 9 — share the top three current questions', () => {
  const HEDGED = 'We might need online payments. Launch ASAP. Also, maybe a blog and a contact form.';
  const questions = [
    { text: 'What exactly are we building?' },
    { text: 'When do you need it live?' },
    { text: 'How many pages do you need?' },
    { text: 'What is your budget?' },
    { text: 'Who is the site for?' },
  ];

  it('greets the client and numbers only the top three current questions', () => {
    const message = buildShareMessage(questions);
    const lines = message.split('\n');
    expect(lines[0]).toBe(SHARE_GREETING);
    expect(lines[0].length).toBeGreaterThan(4);
    expect(lines.slice(1)).toEqual([
      '1. What exactly are we building?',
      '2. When do you need it live?',
      '3. How many pages do you need?',
    ]);
    expect(message).not.toContain('What is your budget?');
    expect(message).not.toContain('Who is the site for?');
  });

  it('includes every question when there are fewer than three, and handles none', () => {
    expect(buildShareMessage(questions.slice(0, 2))).toBe(
      `${SHARE_GREETING}\n1. What exactly are we building?\n2. When do you need it live?`
    );
    expect(buildShareMessage(questions.slice(0, 1))).toBe(`${SHARE_GREETING}\n1. What exactly are we building?`);
    expect(buildShareMessage([])).toBe(SHARE_GREETING);
  });

  it('uses the current wording after edits, removals and custom additions', () => {
    const res = analyzeRequest(HEDGED, { now: TEST_NOW });
    const fields = toEditableFields(res.fields);
    const qs = initQuestionState(res.fields);
    const edited = qs.questions.map((q, index) =>
      index === 0 ? { ...q, text: 'Which features must be ready on launch day?', edited: true } : q
    );
    const current = [
      ...edited,
      {
        id: 'q-custom',
        fieldKey: null,
        fieldLabel: 'Custom question',
        text: 'Do you already have a domain name?',
        originalText: 'Do you already have a domain name?',
        edited: false,
        custom: true,
        score: 0,
        impact: 'Added by you',
        priority: 'low' as const,
      },
    ];
    const message = buildShareMessage(current);
    expect(message).toContain('1. Which features must be ready on launch day?');
    expect(message).toContain(`2. ${current[1].text}`);
    expect(message).toContain(`3. ${current[2].text}`);
    expect(message).not.toContain(current[3].text);
    expect(message).not.toContain('Do you already have a domain name?');
    expect(fields.length).toBe(9);
  });

  it('WhatsApp URL is https://wa.me/?text= with the greeting and top three questions URL-encoded', () => {
    const message = buildShareMessage(questions);
    const url = buildWhatsAppShareUrl(questions);
    expect(url.startsWith('https://wa.me/?text=')).toBe(true);
    expect(url).toBe(`https://wa.me/?text=${encodeURIComponent(message)}`);
    expect(url).not.toContain(' ');
    expect(url).not.toContain('\n');
    expect(decodeURIComponent(url.slice('https://wa.me/?text='.length))).toBe(message);
  });

  it('email URL is a mailto: link with encoded subject and the same message as the body', () => {
    const message = buildShareMessage(questions);
    const url = buildEmailShareUrl(questions);
    expect(url.startsWith('mailto:?subject=')).toBe(true);
    const rest = url.slice('mailto:?subject='.length);
    const [subject, body] = rest.split('&body=');
    expect(subject.length).toBeGreaterThan(3);
    expect(subject).not.toContain(' ');
    expect(decodeURIComponent(subject)).toMatch(/question/i);
    expect(decodeURIComponent(body)).toBe(message);
    expect(url).not.toContain(' ');
    expect(url).not.toContain('\n');
  });

  it('encodes characters that break URLs: &, ?, #, %, +, quotes and the rupee sign', () => {
    const tricky = [
      { text: 'Is the budget ₹50,000 & fixed? #1' },
      { text: 'Do you need A+B or 100% custom?' },
      { text: 'Contact "Priya" at priya@example.com?' },
      { text: 'Never included?' },
    ];
    const message = buildShareMessage(tricky);
    const wa = buildWhatsAppShareUrl(tricky);
    const mail = buildEmailShareUrl(tricky);
    const waText = wa.slice('https://wa.me/?text='.length);
    expect(waText).not.toContain('#');
    expect(waText).not.toContain('&');
    expect(waText).not.toContain('?');
    expect(waText).not.toContain('+');
    expect(waText).not.toContain('"');
    expect(decodeURIComponent(waText)).toBe(message);
    const body = mail.slice(mail.indexOf('&body=') + '&body='.length);
    expect(decodeURIComponent(body)).toBe(message);
    expect(mail.slice('mailto:?subject='.length).split('&body=')[0]).not.toContain('&');
  });
});
