import { expect, test } from '@playwright/test';

test('client clarification link works on a phone and the sender can review replies', async ({ browser, page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Bakery website' }).click();
  await page.getByTestId('analyze-button').click();
  await expect(page.getByTestId('review-workspace')).toBeVisible();
  await page.getByTestId('tab-questions').click();
  await page.getByTestId('ask-client').click();

  const requestLink = await page.getByTestId('client-review-link').inputValue();
  expect(requestLink).toContain('#briefready=');
  await expect.poll(() => page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('briefready.review.v1') ?? 'null') as { workspace?: { clientRequestId?: string } } | null;
    return saved?.workspace?.clientRequestId;
  })).toBeTruthy();

  const clientContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const clientPage = await clientContext.newPage();
  await clientPage.goto(requestLink);
  await expect(clientPage.getByTestId('client-clarification-page')).toBeVisible();
  await expect(clientPage.getByRole('heading', { name: 'Check these project details' })).toBeVisible();

  await clientPage.locator('input[type="date"]').fill('2027-03-15');
  await clientPage.locator('input[inputmode="decimal"]').fill('some budget');
  await clientPage.getByTestId('client-line-wrong-deliverable').check();
  await clientPage.getByTestId('client-answer-correction-deliverable').fill('Bakery online store');
  await clientPage.getByTestId('client-send-answers').click();

  const replyLink = await clientPage.getByTestId('client-reply-link').inputValue();
  expect(replyLink).toContain('#briefready=');
  expect(await clientPage.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await page.goto(replyLink);
  const review = page.getByTestId('client-reply-review');
  await expect(review).toBeVisible();
  await page.getByTestId('history-toggle').check();

  const deadlineReply = review.locator('li').filter({ hasText: 'Deadline' });
  await expect(deadlineReply).toContainText('Confirmed');
  await deadlineReply.getByRole('button', { name: 'Accept' }).click();
  await expect(page.getByTestId('change-history')).toContainText('Client changed Deadline');

  const budgetReply = review.locator('li').filter({ hasText: 'Budget' });
  await expect(budgetReply).toContainText('Unclear');

  const correction = review.locator('li').filter({ hasText: 'Correction to a confirmed line' });
  await expect(correction).toContainText('Confirmed');
  await correction.getByRole('button', { name: 'Accept' }).click();
  await expect(page.getByTestId('change-history')).toContainText('Client changed Deliverable');

  await clientContext.close();
});
