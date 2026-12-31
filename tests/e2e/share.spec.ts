import { expect, test, type Page } from '@playwright/test';

function questionTexts(page: Page): Promise<string[]> {
  return page
    .locator('ol[aria-label="Ranked client questions"] > li textarea')
    .evaluateAll((nodes) => nodes.map((n) => (n as HTMLTextAreaElement).value));
}

function decodeWhatsApp(href: string): string {
  return decodeURIComponent(href.slice('https://wa.me/?text='.length));
}

test('Questions tab shares the top three current questions on WhatsApp and email', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Hedged payments' }).click();
  await page.getByTestId('analyze-button').click();
  await expect(page.getByTestId('review-workspace')).toBeVisible();
  await page.getByTestId('tab-questions').click();

  const wa = page.getByTestId('share-whatsapp');
  const mail = page.getByTestId('share-email');
  await expect(wa).toBeVisible();
  await expect(wa).toContainText('Send on WhatsApp');
  await expect(mail).toBeVisible();
  await expect(mail).toContainText('Send email');

  const all = await questionTexts(page);
  expect(all.length).toBeGreaterThan(3);

  // WhatsApp link: https://wa.me/?text= + greeting + numbered top three, URL-encoded.
  const waHref = (await wa.getAttribute('href')) ?? '';
  expect(waHref.startsWith('https://wa.me/?text=')).toBe(true);
  await expect(wa).toHaveAttribute('target', '_blank');
  const waMessage = decodeWhatsApp(waHref);
  const lines = waMessage.split('\n');
  expect(lines[0]).toMatch(/^Hi! /);
  expect(lines.slice(1)).toEqual([`1. ${all[0]}`, `2. ${all[1]}`, `3. ${all[2]}`]);
  expect(waMessage).not.toContain(all[3]);

  // Email link: mailto: with an encoded subject and the same message as the body.
  const mailHref = (await mail.getAttribute('href')) ?? '';
  expect(mailHref.startsWith('mailto:?subject=')).toBe(true);
  const bodyEncoded = mailHref.slice(mailHref.indexOf('&body=') + '&body='.length);
  expect(decodeURIComponent(bodyEncoded)).toBe(waMessage);

  // Editing the top question updates both links immediately.
  const items = page.locator('ol[aria-label="Ranked client questions"] > li');
  await items.first().locator('textarea').fill('Which features must be ready on launch day?');
  const editedMessage = decodeWhatsApp((await wa.getAttribute('href')) ?? '');
  expect(editedMessage).toContain('1. Which features must be ready on launch day?');
  expect(editedMessage.split('\n')[0]).toBe(lines[0]);
  expect(editedMessage).not.toContain(`1. ${all[0]}`);
  const editedMailBody = ((await mail.getAttribute('href')) ?? '').split('&body=')[1];
  expect(decodeURIComponent(editedMailBody)).toBe(editedMessage);

  // Removing a question brings the next one into the top three.
  const secondText = (await questionTexts(page))[1];
  await items.nth(1).getByRole('button', { name: /Remove question/ }).click();
  await expect(items).toHaveCount(all.length - 1);
  const afterRemove = await questionTexts(page);
  const removedMessage = decodeWhatsApp((await wa.getAttribute('href')) ?? '');
  expect(removedMessage.split('\n').slice(1)).toEqual([
    `1. Which features must be ready on launch day?`,
    `2. ${afterRemove[1]}`,
    `3. ${afterRemove[2]}`,
  ]);
  expect(removedMessage).not.toContain(secondText);

  // A custom question is appended after the top three and does not change the message.
  await page.getByTestId('question-new').fill('Do you already have a domain name?');
  await page.getByTestId('question-add').click();
  await expect(items).toHaveCount(all.length);
  const withCustom = decodeWhatsApp((await wa.getAttribute('href')) ?? '');
  expect(withCustom).toBe(removedMessage);
  expect(withCustom).not.toContain('Do you already have a domain name?');
});
