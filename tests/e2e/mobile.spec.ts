import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test('mobile: brief first, request collapsed and opened by tapping a quote, no horizontal overflow', async ({
  page,
}) => {
  await page.goto('./');

  // No horizontal scrolling on the landing screen
  const landingOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  expect(landingOverflow).toBeLessThanOrEqual(1);

  await page.getByRole('button', { name: 'Clear online store' }).click();
  await page.getByTestId('analyze-button').click();
  await expect(page.getByTestId('review-workspace')).toBeVisible();
  await expect(page.getByTestId('count-confirmed')).toContainText('7');
  await expect(page.getByTestId('count-missing')).toContainText('2');
  // Clear online store has Deliverable, Pages, Features, Deadline and Budget Confirmed.
  await expect(page.getByTestId('verdict-title')).toHaveText('Ready to quote');

  // Task 7: on phones the brief comes before the original request.
  const briefBox = await page.locator('#panel-brief').boundingBox();
  const sourceBox = await page.locator('#source-panel').boundingBox();
  expect(briefBox).not.toBeNull();
  expect(sourceBox).not.toBeNull();
  expect(briefBox!.y).toBeLessThan(sourceBox!.y);

  // The request starts collapsed on phones; compact field rows start closed too.
  const toggleSource = page.getByTestId('toggle-source');
  await expect(toggleSource).toBeVisible();
  await expect(toggleSource).toHaveAttribute('aria-expanded', 'false');
  await expect(toggleSource).toContainText('Show request');
  await expect(page.locator('#source-body')).toBeHidden();
  await expect(page.getByTestId('toggle-budget')).toHaveAttribute('aria-expanded', 'false');

  const reviewOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  expect(reviewOverflow).toBeLessThanOrEqual(1);

  // Opening the request manually works too
  await toggleSource.click();
  await expect(toggleSource).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#source-body')).toBeVisible();
  await toggleSource.click();
  await expect(page.locator('#source-body')).toBeHidden();

  // Tapping a quote inside an opened field row opens the request and highlights it there.
  await page.getByTestId('toggle-budget').click();
  const budgetField = page.getByTestId('field-budget');
  await budgetField.scrollIntoViewIfNeeded();
  await budgetField.locator('[data-testid^="evidence-budget"]').first().click();
  await expect(toggleSource).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#source-body')).toBeVisible();
  await expect(page.locator('#source-panel [data-active-mark="true"]')).toBeVisible();
  await expect(page.locator('#source-panel [data-active-mark="true"]')).toContainText('$4,500');

  // Header actions are reachable on small screens
  await page.getByTestId('copy-pack-header').click();
  await expect(page.getByTestId('toast')).toContainText('Hand-off pack copied');
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  expect(clip).toContain('$4,500');

  // Checklist editing works on mobile
  await page.getByTestId('tab-checklist').click();
  await page.getByTestId('checklist-new').fill('Mobile task');
  await page.getByTestId('checklist-add').click();
  await expect(page.getByTestId('tab-checklist')).toContainText('0/9');

  // Task 9: Questions tab share links are reachable and nothing overflows at 390px
  await page.getByTestId('tab-questions').click();
  await expect(page.getByTestId('share-whatsapp')).toBeVisible();
  await expect(page.getByTestId('share-email')).toBeVisible();
  const shareHref = await page.getByTestId('share-whatsapp').getAttribute('href');
  expect(shareHref).toContain('https://wa.me/?text=');
  const questionsOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  expect(questionsOverflow).toBeLessThanOrEqual(1);

  // Back to edit request via the icon-only header button
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByTestId('header-edit-mobile').click();
  await expect(page.locator('#client-request')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Back to my review' })).toBeVisible();
});
