import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test('mobile: paste, review, highlight, edit and copy without horizontal overflow', async ({ page }) => {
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

  const reviewOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  expect(reviewOverflow).toBeLessThanOrEqual(1);

  // Tapping a quote highlights it in the request panel
  const budgetField = page.getByTestId('field-budget');
  await budgetField.scrollIntoViewIfNeeded();
  await budgetField.locator('[data-testid^="evidence-budget"]').first().click();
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
  await expect(page.getByTestId('tab-checklist')).toContainText('0/10');

  // Back to edit request via the icon-only header button
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByTestId('header-edit-mobile').click();
  await expect(page.locator('#client-request')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Back to my review' })).toBeVisible();
});
