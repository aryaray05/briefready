import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

test('named text, PDF, DOCX and WhatsApp sources are read locally with traceable locations', async ({ page }) => {
  await page.goto('./');
  const pdf = await readFile(join(process.cwd(), 'docs', 'BriefReady-Round2-Project-Report.pdf'));
  const docx = await readFile(join(process.cwd(), 'tests', 'fixtures', 'small-brief.docx'));
  await page.getByTestId('source-file-input').setInputFiles([
    {
      name: 'client-chat.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(
        '[3/1/27, 10:00 AM] Client: We need a 3-page website.\n[3/1/27, 10:02 AM] Freelancer: Budget is ₹99,000.\n[3/1/27, 10:05 AM] Client: We need a contact form.\n[3/1/27, 10:06 AM] Client changed the subject to Project'
      ),
    },
    {
      name: 'round-two-report.pdf',
      mimeType: 'application/pdf',
      buffer: pdf,
    },
    {
      name: 'small-brief.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer: docx,
    },
  ]);

  await expect(page.locator('[data-testid^="source-card-"]')).toHaveCount(3);
  await expect(page.locator('input[value="client-chat"]')).toHaveCount(1);
  const clientPicker = page.getByLabel('Which WhatsApp name is the client?');
  await expect(clientPicker).toBeVisible();
  await clientPicker.selectOption('Client');
  await expect.poll(() => page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('briefready.review.v1') ?? 'null') as { sourceDocuments?: unknown[] } | null;
    return saved?.sourceDocuments?.length ?? 0;
  })).toBe(3);
  await page.reload();
  await expect(page.locator('[data-testid^="source-card-"]')).toHaveCount(3);
  await expect(page.getByLabel('Which WhatsApp name is the client?')).toHaveValue('Client');

  await page.getByTestId('analyze-button').click();
  await expect(page.getByTestId('review-workspace')).toBeVisible();
  await page.getByTestId('toggle-pages').click();
  await expect(page.getByTestId('field-pages')).toContainText('Source: client-chat · Message 3/1/27, 10:00 AM');
  await page.getByTestId('toggle-budget').click();
  await expect(page.getByTestId('field-budget')).toContainText('Source: small-brief · Paragraph 2');
  await expect(page.locator('#source-panel')).not.toContainText('₹99,000');
  await expect(page.locator('#source-panel')).not.toContainText('changed the subject');
});
