import { mkdirSync } from 'node:fs';
import { test } from '@playwright/test';

const BASE_URL = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:3000';
const SHOTS = 'reports/screenshots';

test('capture product screenshots', async ({ browser }) => {
  mkdirSync(SHOTS, { recursive: true });

  // ---------- Desktop ----------
  const desktop = await browser.newContext({
    viewport: { width: 1440, height: 960 },
    deviceScaleFactor: 1,
  });
  const page = await desktop.newPage();
  await page.goto(BASE_URL);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${SHOTS}/01-landing-desktop.png` });
  await page.screenshot({ path: `${SHOTS}/01-landing-desktop-full.png`, fullPage: true });

  await page.getByRole('button', { name: 'Bakery website' }).click();
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${SHOTS}/02-paste-filled.png` });

  await page.getByTestId('analyze-button').click();
  await page.getByTestId('review-workspace').waitFor();
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${SHOTS}/03-review-brief.png` });

  // Highlight a hedged quote in the source panel (compact field rows open first)
  await page.getByTestId('toggle-features').click();
  await page.locator('[data-testid^="evidence-features"]').first().click();
  await page.waitForTimeout(500);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${SHOTS}/04-review-evidence-highlight.png` });
  await page.screenshot({ path: `${SHOTS}/04-review-evidence-highlight-full.png`, fullPage: true });

  // Make a couple of edits to show "Edited by you" + synced checklist
  const pages = page.getByTestId('field-pages');
  await pages.scrollIntoViewIfNeeded();
  await pages.getByTestId('toggle-pages').click();
  await pages.getByTestId('state-pages-confirmed').click();
  await pages.getByTestId('value-pages').fill('5 pages: Home, Menu, About, Contact, Order online');
  const deadline = page.getByTestId('field-deadline');
  await deadline.scrollIntoViewIfNeeded();
  await deadline.getByTestId('toggle-deadline').click();
  await deadline.getByTestId('state-deadline-confirmed').click();
  await deadline.getByTestId('value-deadline').fill('20 April 2027');
  await page.waitForTimeout(300);
  // Frame the edited cards so the sticky header sits at the top, outside the shot.
  // The app uses smooth scrolling, so force an instant jump for a stable capture.
  await page.evaluate(() => {
    const el = document.querySelector('[data-testid="field-pages"]');
    if (el) {
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 96, behavior: 'instant' });
    }
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/05-review-edited.png` });

  await page.getByTestId('tab-checklist').click();
  await page.getByTestId('check-auto-deliverable-0').check();
  await page.getByTestId('check-auto-content-0').check();
  await page.getByTestId('checklist-new').fill('Send a welcome email with next steps');
  await page.getByTestId('checklist-add').click();
  await page.waitForTimeout(400);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${SHOTS}/06-review-checklist.png` });

  await page.getByTestId('tab-questions').click();
  await page.waitForTimeout(400);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${SHOTS}/07-review-questions.png` });
  await desktop.close();

  // ---------- Mobile ----------
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const mpage = await mobile.newPage();
  await mpage.goto(BASE_URL);
  await mpage.waitForTimeout(900);
  await mpage.screenshot({ path: `${SHOTS}/08-mobile-landing.png` });
  await mpage.screenshot({ path: `${SHOTS}/08-mobile-landing-full.png`, fullPage: true });

  await mpage.getByRole('button', { name: 'Bakery website' }).click();
  await mpage.getByTestId('analyze-button').click();
  await mpage.getByTestId('review-workspace').waitFor();
  await mpage.waitForTimeout(700);
  await mpage.screenshot({ path: `${SHOTS}/09-mobile-review.png` });
  await mobile.close();
});
