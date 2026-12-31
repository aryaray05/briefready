import { expect, test } from '@playwright/test';

const BAKERY =
  "Hi! We need a modern website for our bakery. It should feel simple and premium, with online ordering maybe. We need it live ASAP — we'll send the photos and logo.";

const STORAGE_KEY = 'briefready.review.v1';

test('request text is saved and restored on the landing screen', async ({ page }) => {
  await page.goto('./');
  const textarea = page.locator('#client-request');
  await textarea.fill(BAKERY);
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY))
    .toContain('bakery');

  await page.reload();
  await expect(page.getByTestId('review-workspace')).toHaveCount(0);
  await expect(page.locator('#client-request')).toHaveValue(BAKERY);
  await expect(page.getByTestId('analyze-button')).toBeEnabled();
});

test('an edited review is restored after a reload', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Clear online store' }).click();
  await page.getByTestId('analyze-button').click();
  await expect(page.getByTestId('review-workspace')).toBeVisible();
  await expect(page.getByTestId('verdict-title')).toHaveText('Ready to quote');

  // Edit a field value
  await page.getByTestId('toggle-budget').click();
  await page.getByTestId('value-budget').fill('$4,500 (fixed)');
  await expect(page.getByTestId('field-budget').getByTestId('edited-budget')).toBeVisible();

  // Tick a deliverables checklist row
  await page.getByTestId('tab-checklist').click();
  await page.getByTestId('check-auto-deliverable-0').check();
  await expect(page.getByTestId('check-auto-deliverable-0')).toBeChecked();

  // Edit the first client question
  await page.getByTestId('tab-questions').click();
  const firstQuestion = page
    .locator('ol[aria-label="Ranked client questions"] > li')
    .first()
    .locator('textarea');
  await firstQuestion.fill('What style should the store feel like?');
  await expect(
    page.locator('ol[aria-label="Ranked client questions"] > li').first()
  ).toContainText('Edited by you');

  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY))
    .not.toBeNull();

  await page.reload();

  // The review comes straight back with the edits intact
  await expect(page.getByTestId('review-workspace')).toBeVisible();
  await expect(page.locator('#source-panel')).toContainText('6-page online store');
  await expect(page.getByTestId('count-confirmed')).toContainText('7');
  await expect(page.getByTestId('count-missing')).toContainText('2');
  await expect(page.getByTestId('verdict-title')).toHaveText('Ready to quote');
  await expect(page.getByTestId('field-budget').getByTestId('edited-budget')).toBeVisible();
  await expect(page.getByTestId('field-budget').getByTestId('summary-value-budget')).toHaveText(
    '$4,500 (fixed)'
  );
  await page.getByTestId('tab-checklist').click();
  await expect(page.getByTestId('check-auto-deliverable-0')).toBeChecked();
  await page.getByTestId('tab-questions').click();
  await expect(
    page.locator('ol[aria-label="Ranked client questions"] > li').first().locator('textarea')
  ).toHaveValue('What style should the store feel like?');
});

test('New request clears an unedited review straight away, but asks before discarding edits', async ({
  page,
}) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Bakery website' }).click();
  await page.getByTestId('analyze-button').click();
  await expect(page.getByTestId('review-workspace')).toBeVisible();

  // No edits yet: New request clears without a prompt.
  await page.getByTestId('header-new').click();
  await expect(page.getByTestId('confirm-replace')).toHaveCount(0);
  await expect(page.locator('#client-request')).toHaveValue('');
  await expect(page.getByTestId('analyze-button')).toContainText('Draft my brief');

  // Analyze again and confirm Pages (an edit).
  await page.getByRole('button', { name: 'Bakery website' }).click();
  await page.getByTestId('analyze-button').click();
  await expect(page.getByTestId('review-workspace')).toBeVisible();
  await page.getByTestId('toggle-pages').click();
  await page.getByTestId('draft-pages').fill('5 pages');
  await page.getByTestId('confirm-pages').click();
  await expect(page.getByTestId('field-pages').getByTestId('edited-pages')).toBeVisible();

  // New request now asks first. Cancel keeps the edited review.
  await page.getByTestId('header-new').click();
  const dialog = page.getByTestId('confirm-replace');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Start a new request?');
  await dialog.getByRole('button', { name: 'Keep my review' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('review-workspace')).toBeVisible();
  await expect(page.getByTestId('field-pages').getByTestId('summary-value-pages')).toHaveText('5 pages');

  // Escape also cancels and keeps the review.
  await page.getByTestId('header-new').click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('review-workspace')).toBeVisible();

  // Confirming discards the review and removes the saved copy.
  await page.getByTestId('header-new').click();
  await dialog.getByRole('button', { name: 'Discard and start new' }).click();
  await expect(page.locator('#client-request')).toHaveValue('');
  await expect(page.getByTestId('analyze-button')).toContainText('Draft my brief');
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBeNull();

  await page.reload();
  await expect(page.locator('#client-request')).toHaveValue('');
  await expect(page.getByTestId('review-workspace')).toHaveCount(0);
});

test('re-analyzing an edited review asks before replacing it', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Bakery website' }).click();
  await page.getByTestId('analyze-button').click();
  await expect(page.getByTestId('review-workspace')).toBeVisible();

  // Confirm Pages so the review has edits.
  await page.getByTestId('toggle-pages').click();
  await page.getByTestId('draft-pages').fill('5 pages');
  await page.getByTestId('confirm-pages').click();
  await expect(page.getByTestId('field-pages').getByTestId('edited-pages')).toBeVisible();

  await page.getByTestId('header-edit').click();
  await expect(page.locator('#client-request')).toHaveValue(BAKERY);
  await page.getByTestId('analyze-button').click();

  const dialog = page.getByTestId('confirm-replace');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Replace your edited review?');
  await dialog.getByRole('button', { name: 'Keep my review' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('review-workspace')).toHaveCount(0);

  // The review and its edits are still there via "Back to my review".
  await page.getByRole('button', { name: 'Back to my review' }).click();
  await expect(page.getByTestId('field-pages').getByTestId('summary-value-pages')).toHaveText('5 pages');

  // Confirming replaces it with a fresh, unedited review.
  await page.getByTestId('header-edit').click();
  await page.getByTestId('analyze-button').click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Replace and analyze' }).click();
  await expect(page.getByTestId('review-workspace')).toBeVisible();
  await expect(page.getByTestId('field-pages')).toContainText('Missing');
  await expect(page.getByTestId('field-pages').getByTestId('summary-value-pages')).toHaveText(
    'To be confirmed'
  );
  await expect(page.getByTestId('field-pages').getByTestId('edited-pages')).toHaveCount(0);
});

test('privacy wording says saved only in this browser and keeps the Google note', async ({ page }) => {
  await page.goto('./');
  const body = page.locator('body');
  await expect(body).toContainText('saved only in this browser');
  await expect(body).not.toContainText(/nothing stored|never stored|not stored|nothing saved/i);
  await expect(body).toContainText("Google's Gemini API");
  const banner = page.getByRole('banner');
  await expect(banner).toContainText('saved only in this browser');

  await page.getByRole('button', { name: 'Bakery website' }).click();
  await page.getByTestId('analyze-button').click();
  await expect(page.getByTestId('review-workspace')).toBeVisible();
  await expect(banner).not.toContainText(/nothing stored|never stored|not stored/i);
  await expect(page.locator('body')).not.toContainText(/nothing stored|never stored|not stored/i);
});
