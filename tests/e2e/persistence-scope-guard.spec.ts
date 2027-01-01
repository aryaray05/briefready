import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  // Keep these new analysis calls separate from the shared server's 20/minute limit.
  await page.context().setExtraHTTPHeaders({ 'x-forwarded-for': '203.0.113.199' });
});

test('Scope Guard reviews changes before approval and keeps the agreed version', async ({ page }) => {
  await page.goto('./');
  await page.locator('#client-request').fill(
    'We need a 5-page website with a contact form. The project budget is ₹40,000. Launch by 15 March 2027.'
  );
  await page.getByTestId('analyze-button').click();
  await expect(page.getByTestId('review-workspace')).toBeVisible();

  const scope = page.getByTestId('scope-guard');
  await scope.getByTestId('mark-as-agreed').click();
  await expect(scope.getByTestId('version-snapshot-1')).toBeVisible();
  await expect(scope.getByTestId('version-snapshot-1')).toContainText('₹40,000');
  await expect(scope.getByTestId('version-snapshot-1')).toContainText('15 March 2027');

  await scope.getByTestId('scope-followup-input').fill('Can you also add a blog and deliver one week earlier?');
  await scope.getByTestId('check-followup').click();
  const report = scope.getByTestId('scope-followup-report');
  await expect(report).toBeVisible();
  await expect(report.getByTestId('scope-change-list')).toContainText('New');
  await expect(report.getByTestId('scope-change-list')).toContainText('Blog');
  await expect(report.getByTestId('scope-change-list')).toContainText('Changed');
  await expect(report.getByTestId('scope-change-list')).toContainText('Deadline');
  await expect(report.getByTestId('scope-change-list')).toContainText('Unclear');
  await expect(report).toContainText('Features may affect price');
  await expect(report).toContainText('Confirm delivery date');
  await expect(report.getByTestId('scope-change-request')).toContainText('price');
  await expect(report.getByTestId('scope-change-request')).toContainText('delivery date');
  await expect(report.getByTestId('scope-copy-draft')).toBeVisible();
  await expect(report.getByTestId('scope-whatsapp')).toHaveAttribute('href', /wa\.me/);
  await expect(report.getByTestId('scope-email')).toHaveAttribute('href', /^mailto:/);

  // A check alone leaves the saved brief at version 1.
  await expect(scope.getByTestId('version-snapshot-1')).toContainText('Contact form');
  await expect(scope.getByTestId('version-snapshot-1')).not.toContainText('Blog');
  await expect(page.getByTestId('summary-value-features')).toHaveText('Contact form');
  await expect(page.getByTestId('summary-value-deadline')).toHaveText('By 15 March 2027');
  await report.getByTestId('approve-followup').click();
  await expect(page.getByTestId('summary-value-features')).toHaveText('Contact form + Blog');
  await scope.getByTestId('view-version-2').click();
  await expect(scope.getByTestId('version-snapshot-2')).toContainText('Blog');
  await expect(scope.getByTestId('version-snapshot-2')).toContainText('Unclear · To be confirmed');
  await expect(scope.getByTestId('version-snapshot-2')).toContainText('Approved changes');

  await scope.getByTestId('view-version-1').click();
  await expect(scope.getByTestId('version-snapshot-1')).toContainText('₹40,000');
  await expect(scope.getByTestId('version-snapshot-1')).not.toContainText('Blog');

  await page.reload();
  await expect(page.getByTestId('review-workspace')).toBeVisible();
  const restoredScope = page.getByTestId('scope-guard');
  await expect(restoredScope.getByTestId('view-version-1')).toBeVisible();
  await expect(restoredScope.getByTestId('view-version-2')).toBeVisible();
  await restoredScope.getByTestId('view-version-1').click();
  await expect(restoredScope.getByTestId('version-snapshot-1')).toContainText('₹40,000');
});

test('unclassifiable follow-up sentences stay under Needs your review', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  await page.locator('#client-request').fill('We need a 5-page website with a contact form and a budget of ₹40,000. Launch by 15 March 2027.');
  await page.getByTestId('analyze-button').click();
  await expect(page.getByTestId('review-workspace')).toBeVisible();
  const scope = page.getByTestId('scope-guard');
  await scope.getByTestId('mark-as-agreed').focus();
  await page.keyboard.press('Enter');
  await expect(scope.getByTestId('version-snapshot-1')).toBeVisible();
  await scope.getByTestId('scope-followup-input').fill('Our founder is visiting next month.');
  await scope.getByTestId('check-followup').click();
  await expect(scope.getByTestId('scope-needs-review')).toContainText('Our founder is visiting next month.');
  await expect(scope.getByTestId('approve-followup')).toBeDisabled();
  await expect(scope).not.toContainText('No scope change detected in this message.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
