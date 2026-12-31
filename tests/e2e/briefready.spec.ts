import { expect, test, type Page } from '@playwright/test';

const BAKERY =
  "Hi! We need a modern website for our bakery. It should feel simple and premium, with online ordering maybe. We need it live ASAP — we'll send the photos and logo.";

const HEDGED_PAYMENTS = 'We might need online payments. Launch ASAP. Also, maybe a blog and a contact form.';

const CLEAR_STORE =
  'We need a 6-page online store for our coffee brand by 15 March 2027 with a budget of $4,500. It needs product pages, a cart and checkout, and online payments. We will send product photos and our logo. Sign-off when orders can be placed and paid for.';

async function readClipboard(page: Page): Promise<string> {
  const text = await page.evaluate(() => navigator.clipboard.readText());
  // Windows clipboard normalises line endings to CRLF; compare with plain LF.
  return text.replace(/\r\n/g, '\n');
}

async function openReviewFromExample(page: Page, exampleLabel: string) {
  await page.goto('./');
  await page.getByRole('button', { name: exampleLabel }).click();
  await page.getByTestId('analyze-button').click();
  await expect(page.getByTestId('review-workspace')).toBeVisible();
}

/** Compact field rows start closed; open one to reach its value editor, quotes and label buttons. */
async function openField(page: Page, key: string) {
  const toggle = page.getByTestId(`toggle-${key}`);
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') {
    await toggle.click();
  }
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}

test('core workflow: paste, inspect, confirm, edit, ask, copy', async ({ page }) => {
  await page.goto('./');

  // Landing / paste screen
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Turn a vague client request');
  const textarea = page.locator('#client-request');
  const analyzeButton = page.getByTestId('analyze-button');
  await expect(textarea).toHaveValue('');
  await expect(analyzeButton).toBeDisabled();

  // Example chip fills the textarea and updates the counter
  await page.getByRole('button', { name: 'Bakery website' }).click();
  await expect(textarea).toHaveValue(BAKERY);
  await expect(page.locator('#request-counter')).toHaveText(`${BAKERY.length} / 8,000`);
  await expect(analyzeButton).toBeEnabled();

  // Ctrl+Enter submits
  await textarea.focus();
  await page.keyboard.press('Control+Enter');

  // Review workspace appears
  await expect(page.getByTestId('review-workspace')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your draft brief is ready to check.');
  // Task 7: the Rules-only note is one quiet line — no rule-match count, no milliseconds.
  const engineNote = page.getByTestId('engine-note');
  await expect(engineNote).toContainText('Rules-only engine');
  await expect(engineNote).not.toContainText(/rule match|\bms\b/i);

  // Task 7: verdict at the top — Bakery is Not ready to quote, with the open quote fields named.
  const verdict = page.getByTestId('verdict');
  await expect(verdict).toHaveAttribute('data-ready', 'false');
  await expect(page.getByTestId('verdict-title')).toHaveText('Not ready to quote');
  await expect(page.getByTestId('verdict-detail')).toContainText(
    'Pages & scope, Features, Deadline, Budget'
  );
  await expect(page.getByTestId('verdict-detail')).not.toContainText('Deliverable');

  // Original request is shown read-only beside the review, with flagged wording
  const source = page.locator('#source-panel');
  await expect(source).toContainText('We need a modern website for our bakery.');
  await expect(source).toContainText('Read-only');
  expect(await source.locator('mark').count()).toBeGreaterThanOrEqual(3);
  const flaggedChips = source.locator('button[aria-pressed]');
  expect(await flaggedChips.count()).toBeGreaterThanOrEqual(3);

  // Three honest labels: Bakery = 2 confirmed, 3 unclear, 4 missing
  await expect(page.getByTestId('count-confirmed')).toContainText('2');
  await expect(page.getByTestId('count-unclear')).toContainText('3');
  await expect(page.getByTestId('count-missing')).toContainText('4');

  const deliverable = page.getByTestId('field-deliverable');
  const pages = page.getByTestId('field-pages');
  const features = page.getByTestId('field-features');
  const deadline = page.getByTestId('field-deadline');

  // Task 7: compact rows show name, value and label at a glance; details are closed until opened.
  await expect(deliverable.getByTestId('summary-value-deliverable')).toHaveText('Website');
  await expect(pages.getByTestId('summary-value-pages')).toHaveText('To be confirmed');
  await expect(features.getByTestId('summary-value-features')).toHaveText('To be confirmed');
  await expect(deliverable).toContainText('Confirmed');
  await expect(pages).toContainText('Missing');
  await expect(pages.getByTestId('value-pages')).toBeHidden();
  await expect(features).toContainText('Unclear');
  await expect(deadline).toContainText('Unclear');
  await expect(pages.getByTestId('toggle-pages')).toHaveAttribute('aria-expanded', 'false');

  // Opening a row reveals the placeholder, draft input, reason, quotes and label buttons.
  await openField(page, 'features');
  await expect(features.getByTestId('value-features')).toHaveText('To be confirmed');
  await expect(features.getByTestId('why-features')).toBeVisible();
  await expect(features.getByTestId('why-features')).toContainText('Why:');
  await expect(features.getByTestId('state-features-confirmed')).toBeVisible();

  // Selecting evidence highlights the quote in the read-only source
  const hedgedEvidence = features.locator('[data-testid^="evidence-features"]').first();
  await hedgedEvidence.click();
  await expect(hedgedEvidence).toHaveAttribute('aria-pressed', 'true');
  const activeMark = source.locator('[data-active-mark="true"]');
  await expect(activeMark).toBeVisible();
  await expect(activeMark).toContainText(/online ordering/i);

  // Clicking a flagged-word chip highlights it too
  await source.getByRole('button', { name: /ASAP/i }).click();
  await expect(source.locator('[data-active-mark="true"]')).toContainText('ASAP');

  // Missing field shows a draft input + Confirm button. Typing applies nothing until Confirm.
  await openField(page, 'pages');
  const pagesDraft = pages.getByTestId('draft-pages');
  const pagesConfirm = pages.getByTestId('confirm-pages');
  await expect(pagesDraft).toBeVisible();
  await expect(pagesConfirm).toBeDisabled();
  await pagesDraft.fill('5 pages: Home, Menu, About, Contact, Order online');
  await expect(pages.getByTestId('value-pages')).toHaveText('To be confirmed');
  await expect(pages.getByTestId('state-pages-missing')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('count-confirmed')).toContainText('2');
  await expect(page.getByTestId('count-missing')).toContainText('4');
  await expect(pages.getByTestId('edited-pages')).toHaveCount(0);
  await pagesConfirm.click();
  await expect(pages.getByTestId('state-pages-confirmed')).toHaveAttribute('aria-pressed', 'true');
  const pagesValue = pages.getByTestId('value-pages');
  await expect(pagesValue).toHaveValue('5 pages: Home, Menu, About, Contact, Order online');
  await expect(pages.getByTestId('summary-value-pages')).toHaveText(
    '5 pages: Home, Menu, About, Contact, Order online'
  );
  await expect(pages.getByTestId('edited-pages')).toBeVisible();
  await expect(pages).toContainText('Edited by you');
  await expect(page.getByTestId('count-confirmed')).toContainText('3');
  await expect(page.getByTestId('count-missing')).toContainText('3');
  // Verdict stays Not ready and drops Pages & scope from the open list.
  await expect(page.getByTestId('verdict-title')).toHaveText('Not ready to quote');
  await expect(page.getByTestId('verdict-detail')).toContainText('Features, Deadline, Budget');
  await expect(page.getByTestId('verdict-detail')).not.toContainText('Pages & scope');

  // Changing a label never erases typed text: type a draft on Unclear Features, switch
  // labels, then confirm — the typed wording survives and is applied. Reset restores the
  // analysis label and placeholder (and Task 3 brings the Features question back).
  const featuresDraft = features.getByTestId('draft-features');
  await featuresDraft.fill('Online ordering');
  await expect(features.getByTestId('value-features')).toHaveText('To be confirmed');
  await features.getByTestId('state-features-missing').click();
  await expect(featuresDraft).toHaveValue('Online ordering');
  await features.getByTestId('state-features-unclear').click();
  await expect(featuresDraft).toHaveValue('Online ordering');
  await features.getByTestId('state-features-confirmed').click();
  const featuresValue = features.getByTestId('value-features');
  await expect(featuresValue).toHaveValue('Online ordering');
  await expect(features.getByTestId('edited-features')).toBeVisible();
  await features.getByTestId('reset-features').click();
  await expect(featuresValue).toHaveText('To be confirmed');
  await expect(features.getByTestId('edited-features')).toHaveCount(0);
  await expect(features.getByTestId('state-features-unclear')).toHaveAttribute('aria-pressed', 'true');
  await expect(featuresDraft).toHaveValue('');

  // Confirm the deadline explicitly (it was only "ASAP") via its draft input + Confirm button
  await openField(page, 'deadline');
  await deadline.getByTestId('draft-deadline').fill('20 April 2027');
  await deadline.getByTestId('confirm-deadline').click();
  await expect(deadline.getByTestId('value-deadline')).toHaveValue('20 April 2027');
  await expect(deadline.getByTestId('edited-deadline')).toBeVisible();

  // Deliverables checklist tab: one row per thing to hand over, auto-synced from
  // the edited brief. Pages were typed as a list (5 rows), Features is Unclear
  // ("(to confirm)"), Content is two client assets — 9 rows, none for budget or deadline.
  await page.getByTestId('tab-checklist').click();
  await expect(page.getByTestId('tab-checklist')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('heading', { name: 'Deliverables checklist' })).toBeVisible();
  await expect(page.getByTestId('tab-checklist')).toContainText('0/9');
  const checklistTexts = page.locator('textarea[data-testid^="checklist-text-"]');
  await expect(checklistTexts).toHaveCount(9);
  const checklistValues = await checklistTexts.evaluateAll((nodes) =>
    nodes.map((n) => (n as HTMLTextAreaElement).value)
  );
  expect(checklistValues).toEqual([
    'Website',
    'Home',
    'Menu',
    'About',
    'Contact',
    'Order online',
    'Online ordering (to confirm)',
    'Photos (from client)',
    'Logo (from client)',
  ]);
  await expect(page.getByTestId('checklist-text-auto-deliverable-0')).toHaveValue('Website');
  await expect(page.getByTestId('checklist-text-auto-pages-0')).toHaveValue('Home');
  await expect(page.getByTestId('checklist-text-auto-features-0')).toHaveValue('Online ordering (to confirm)');
  await expect(page.getByTestId('checklist-text-auto-content-0')).toHaveValue('Photos (from client)');
  await expect(page.getByTestId('checklist-text-auto-content-1')).toHaveValue('Logo (from client)');
  await expect(page.locator('[data-testid^="checklist-item-auto-budget"]')).toHaveCount(0);
  await expect(page.locator('[data-testid^="checklist-item-auto-deadline"]')).toHaveCount(0);

  await page.getByTestId('check-auto-deliverable-0').check();
  await expect(page.getByText('1 of 9 done')).toBeVisible();
  await expect(page.getByTestId('tab-checklist')).toContainText('1/9');

  // Add a custom checklist item
  await page.getByTestId('checklist-new').fill('Send a welcome email with next steps');
  await page.getByTestId('checklist-add').click();
  await expect(page.getByTestId('checklist-new')).toHaveValue('');
  await expect(checklistTexts).toHaveCount(10);
  await expect(checklistTexts.last()).toHaveValue('Send a welcome email with next steps');
  await expect(page.getByText('1 of 10 done')).toBeVisible();
  await expect(checklistTexts.last()).toHaveValue('Send a welcome email with next steps');

  // Questions tab: ranked by impact, top 3 marked. Pages and Deadline are now
  // Confirmed, so their questions have left the list (7 -> 5).
  await page.getByTestId('tab-questions').click();
  const questionItems = page.locator('ol[aria-label="Ranked client questions"] > li');
  await expect(questionItems).toHaveCount(5);
  await expect(questionItems.nth(0)).toContainText('Features');
  await expect(questionItems.nth(0)).toContainText('Ask first');
  await expect(questionItems.nth(0)).toContainText('High impact');
  await expect(questionItems.nth(1)).toContainText('Budget');
  await expect(questionItems.nth(1)).toContainText('Ask first');
  await expect(questionItems.nth(2)).toContainText('Definition of done');
  await expect(questionItems.nth(2)).toContainText('Ask first');
  await expect(questionItems.nth(3)).not.toContainText('Ask first');
  await expect(questionItems.filter({ hasText: 'Pages & scope' })).toHaveCount(0);
  await expect(questionItems.filter({ hasText: 'Deadline' })).toHaveCount(0);
  // Task 7: no "Impact score" anywhere in the Questions tab.
  await expect(page.locator('#panel-questions')).not.toContainText('Impact score');

  // Edit the top question
  const firstQuestion = questionItems.nth(0).locator('textarea');
  await firstQuestion.fill('Which features must be ready on launch day?');
  await expect(questionItems.nth(0)).toContainText('Edited by you');

  // Add a custom question
  await page.getByTestId('question-new').fill('Do you already have a domain name?');
  await page.getByTestId('question-add').click();
  await expect(questionItems).toHaveCount(6);
  await expect(questionItems.last().locator('textarea')).toHaveValue('Do you already have a domain name?');

  // Brief tab groups the fields under the three honest headings
  await page.getByTestId('tab-brief').click();
  await expect(page.getByTestId('group-confirmed')).toContainText('Confirmed requirements');
  await expect(page.getByTestId('group-confirmed')).toContainText('Pages & scope');
  await expect(page.getByTestId('group-unclear')).toContainText('Unclear wording');
  await expect(page.getByTestId('group-unclear')).toContainText('Features');
  await expect(page.getByTestId('group-missing')).toContainText('Decisions still missing');
  await expect(page.getByTestId('group-missing')).toContainText('Budget');

  // Copy brief (from the Brief tab): clean client-sendable text, grouped, no internal notes
  await page.getByTestId('copy-brief').click();
  await expect(page.getByTestId('toast')).toContainText('Draft brief copied');
  let clip = await readClipboard(page);
  expect(clip).toContain('DRAFT BRIEF');
  const iConfirmed = clip.indexOf('Confirmed requirements');
  const iUnclear = clip.indexOf('Unclear wording');
  const iMissing = clip.indexOf('Decisions still missing');
  const iOriginal = clip.indexOf('Original request:');
  expect(iConfirmed).toBeGreaterThanOrEqual(0);
  expect(iUnclear).toBeGreaterThan(iConfirmed);
  expect(iMissing).toBeGreaterThan(iUnclear);
  expect(iOriginal).toBeGreaterThan(iMissing);
  expect(clip).toContain('Pages & scope: 5 pages: Home, Menu, About, Contact, Order online');
  expect(clip).toContain('Deadline: 20 April 2027');
  expect(clip).toContain('Features: To be confirmed');
  expect(clip).toMatch(/Client quote: ".*online ordering.*"/i);
  expect(clip).toContain('Audience & goal: To be confirmed');
  expect(clip).toContain(`Original request:\n"${BAKERY}"`);
  expect(clip).not.toContain('Why:');
  expect(clip).not.toContain('Edited by you');
  expect(clip).not.toContain('Status:');
  expect(clip).not.toContain('Impact score');
  expect(clip).not.toContain('rule match');

  // Copy checklist
  await page.getByTestId('tab-checklist').click();
  await page.getByTestId('copy-checklist').click();
  await expect(page.getByTestId('toast')).toContainText('Checklist copied');
  clip = await readClipboard(page);
  expect(clip).toContain('DELIVERABLES CHECKLIST (1/10 done)');
  expect(clip).toContain('[x] Website');
  expect(clip).toContain('[ ] Home');
  expect(clip).toContain('[ ] Online ordering (to confirm)');
  expect(clip).toContain('[ ] Photos (from client)');
  expect(clip).toContain('[ ] Logo (from client)');
  expect(clip).toContain('[ ] Send a welcome email with next steps');
  expect(clip).not.toContain('DELIVERY CHECKLIST');

  // Copy questions
  await page.getByTestId('tab-questions').click();
  await page.getByTestId('copy-questions').click();
  await expect(page.getByTestId('toast')).toContainText('Client questions copied');
  clip = await readClipboard(page);
  expect(clip).toContain('A few questions before we start (ordered by impact):');
  expect(clip).toContain('1. Which features must be ready on launch day?');
  expect(clip).toContain('6. Do you already have a domain name?');

  // Copy the full hand-off pack
  await page.getByTestId('copy-pack-header').click();
  await expect(page.getByTestId('toast')).toContainText('Hand-off pack copied');
  clip = await readClipboard(page);
  expect(clip).toContain('BRIEFREADY — HAND-OFF PACK');
  expect(clip).toContain('1. DRAFT BRIEF');
  expect(clip).toContain('2. DELIVERABLES CHECKLIST');
  expect(clip).toContain('3. CLIENT QUESTIONS');
  // The original request now lives inside the clean brief (no separate fourth section)
  expect(clip).toContain(`Original request:\n"${BAKERY}"`);
  expect(clip).not.toContain('4. ORIGINAL REQUEST');
  expect(clip).toContain('Pages & scope: 5 pages: Home, Menu, About, Contact, Order online');
  expect(clip).toContain('Send a welcome email with next steps');
  expect(clip).not.toContain('Why:');

  // Edit request: text is kept, and the review can be reopened without losing edits
  await page.getByTestId('header-edit').click();
  await expect(page.locator('#client-request')).toHaveValue(BAKERY);
  await expect(page.getByRole('button', { name: 'Back to my review' })).toBeVisible();
  await expect(page.getByTestId('analyze-button')).toContainText('Re-analyze request');
  await page.getByRole('button', { name: 'Back to my review' }).click();
  await expect(page.getByTestId('review-workspace')).toBeVisible();
  await expect(page.getByTestId('field-pages')).toContainText('Confirmed');
  await expect(page.getByTestId('field-pages').getByTestId('summary-value-pages')).toHaveText(
    '5 pages: Home, Menu, About, Contact, Order online'
  );
  await page.getByTestId('tab-questions').click();
  await expect(
    page.locator('ol[aria-label="Ranked client questions"] > li').first().locator('textarea')
  ).toHaveValue('Which features must be ready on launch day?');

  // New request clears everything. Task 8: this review has edits, so it asks first.
  await page.getByTestId('header-new').click();
  const replaceDialog = page.getByTestId('confirm-replace');
  await expect(replaceDialog).toBeVisible();
  await expect(replaceDialog).toContainText('Start a new request?');
  await replaceDialog.getByRole('button', { name: 'Discard and start new' }).click();
  await expect(replaceDialog).toHaveCount(0);
  await expect(page.locator('#client-request')).toHaveValue('');
  await expect(page.getByTestId('analyze-button')).toContainText('Draft my brief');
  await expect(page.getByRole('button', { name: 'Back to my review' })).toHaveCount(0);
});

test('hedged request: nothing hedged is ever shown as Confirmed', async ({ page }) => {
  await openReviewFromExample(page, 'Hedged payments');

  await expect(page.getByTestId('count-confirmed')).toContainText('0');
  await expect(page.getByTestId('count-unclear')).toContainText('2');
  await expect(page.getByTestId('count-missing')).toContainText('7');

  // Task 7: verdict names all five quote fields when nothing is Confirmed.
  await expect(page.getByTestId('verdict-title')).toHaveText('Not ready to quote');
  await expect(page.getByTestId('verdict-detail')).toContainText(
    'Deliverable, Pages & scope, Features, Deadline, Budget'
  );

  // No field is Confirmed, and there is no confirmed evidence anywhere
  await expect(page.getByTestId('field-deliverable')).toContainText('Missing');
  await expect(page.getByTestId('field-features')).toContainText('Unclear');
  await expect(page.getByTestId('field-deadline')).toContainText('Unclear');
  const briefPanel = page.locator('#panel-brief');
  await expect(briefPanel).not.toContainText('AI quote · verified');
  // "Unclear" chips may exist on evidence, but no state button labelled Confirmed is pressed
  const pressedConfirmed = briefPanel.locator('[data-testid^="state-"][data-testid$="-confirmed"][aria-pressed="true"]');
  await expect(pressedConfirmed).toHaveCount(0);

  // Every field value is the placeholder
  const fieldValues = await briefPanel
    .locator('[data-testid^="value-"]')
    .evaluateAll((nodes) => nodes.map((n) => (n as HTMLElement).textContent?.trim() ?? ''));
  expect(fieldValues).toHaveLength(9);
  expect(fieldValues.every((value) => value === 'To be confirmed')).toBe(true);

  // Top 3 questions are deliverable first, then deadline, then pages
  await page.getByTestId('tab-questions').click();
  const items = page.locator('ol[aria-label="Ranked client questions"] > li');
  await expect(items).toHaveCount(9);
  await expect(items.nth(0)).toContainText('Deliverable');
  await expect(items.nth(1)).toContainText('Deadline');
  await expect(items.nth(2)).toContainText('Pages & scope');
  await expect(items.nth(0)).toContainText('Ask first');
  await expect(items.nth(3)).not.toContainText('Ask first');
});

test('verdict: Not ready to quote turns Ready to quote once all five quote fields are Confirmed', async ({
  page,
}) => {
  await openReviewFromExample(page, 'Hedged payments');

  const verdict = page.getByTestId('verdict');
  await expect(verdict).toHaveAttribute('data-ready', 'false');
  await expect(page.getByTestId('verdict-title')).toHaveText('Not ready to quote');
  await expect(page.getByTestId('verdict-detail')).toContainText(
    'Deliverable, Pages & scope, Features, Deadline, Budget'
  );
  // One-line Rules-only note: no rule-match count and no milliseconds.
  await expect(page.getByTestId('engine-note')).not.toContainText(/rule match|\bms\b/i);

  // Compact rows: name, value, label; details closed.
  const deliverable = page.getByTestId('field-deliverable');
  await expect(deliverable.getByTestId('summary-value-deliverable')).toHaveText('To be confirmed');
  await expect(deliverable.getByTestId('toggle-deliverable')).toContainText('Deliverable');
  await expect(deliverable.getByTestId('toggle-deliverable')).toContainText('Missing');
  await expect(deliverable.getByTestId('why-deliverable')).toBeHidden();
  await openField(page, 'deliverable');
  await expect(deliverable.getByTestId('why-deliverable')).toBeVisible();
  await expect(deliverable.getByTestId('state-deliverable-confirmed')).toBeVisible();

  const answers: [string, string][] = [
    ['deliverable', 'Website'],
    ['pages', '5 pages'],
    ['features', 'Online payments, Blog, Contact form'],
    ['deadline', '20 April 2027'],
    ['budget', '₹50,000'],
  ];
  for (const [key, value] of answers) {
    await openField(page, key);
    await page.getByTestId(`draft-${key}`).fill(value);
    await page.getByTestId(`confirm-${key}`).click();
    await expect(page.getByTestId(`state-${key}-confirmed`)).toHaveAttribute('aria-pressed', 'true');
  }

  await expect(verdict).toHaveAttribute('data-ready', 'true');
  await expect(page.getByTestId('verdict-title')).toHaveText('Ready to quote');
  await expect(page.getByTestId('verdict-detail')).toContainText(
    'Deliverable, Pages, Features, Deadline and Budget are all Confirmed'
  );

  // Reopening Budget flips the verdict back and names only Budget.
  await page.getByTestId('state-budget-unclear').click();
  await expect(verdict).toHaveAttribute('data-ready', 'false');
  await expect(page.getByTestId('verdict-title')).toHaveText('Not ready to quote');
  await expect(page.getByTestId('verdict-detail')).toContainText('Still open: Budget');
});

test('API contract: validation, no-store headers, verbatim quotes only', async ({ request }) => {
  const health = await request.get('/api/health');
  expect(health.status()).toBe(200);
  expect((await health.json()).ok).toBe(true);

  const tooShort = await request.post('/api/analyze', { data: { text: 'too short' } });
  expect(tooShort.status()).toBe(400);
  expect((await tooShort.json()).error.message).toContain('at least 10 characters');

  const tooLong = await request.post('/api/analyze', { data: { text: 'a'.repeat(8001) } });
  expect(tooLong.status()).toBe(400);
  expect((await tooLong.json()).error.message).toContain('8,000');

  const wrongType = await request.post('/api/analyze', { data: { text: 123 } });
  expect(wrongType.status()).toBe(400);

  const malformed = await request.post('/api/analyze', {
    headers: { 'Content-Type': 'application/json' },
    data: '{not json',
  });
  expect(malformed.status()).toBe(400);

  const ok = await request.post('/api/analyze', { data: { text: CLEAR_STORE } });
  expect(ok.status()).toBe(200);
  expect(ok.headers()['cache-control']).toContain('no-store');
  const { analysis } = await ok.json();
  expect(analysis.originalText).toBe(CLEAR_STORE);
  expect(analysis.counts).toEqual({ confirmed: 7, unclear: 0, missing: 2 });
  expect(['rules-only', 'gemini+rules']).toContain(analysis.engine);
  if (analysis.engine === 'rules-only') {
    expect(analysis.model).toBeNull();
  } else {
    expect(typeof analysis.fallbackReason).toBe('string');
  }

  // Every piece of evidence is a verbatim span that code decided the state for
  for (const field of analysis.fields) {
    for (const ev of field.evidence) {
      expect(CLEAR_STORE.slice(ev.start, ev.end)).toBe(ev.quote);
      expect(['confirmed', 'unclear']).toContain(ev.state);
    }
    if (field.state !== 'confirmed') {
      expect(field.value).toBe('To be confirmed');
      expect(field.evidence.some((ev: { state: string }) => ev.state === 'confirmed')).toBe(false);
    }
  }
  const budget = analysis.fields.find((f: { key: string }) => f.key === 'budget');
  expect(budget.state).toBe('confirmed');
  expect(budget.value).toContain('$4,500');
});
