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

  // ---------- Named sources ----------
  const sourcesContext = await browser.newContext({
    viewport: { width: 1440, height: 960 },
    deviceScaleFactor: 1,
  });
  const sourcesPage = await sourcesContext.newPage();
  await sourcesPage.goto(BASE_URL);
  await sourcesPage.locator('#client-request').fill('We need a 5-page website with a contact form and a launch date.');
  await sourcesPage.getByTestId('add-pasted-source').click();
  await sourcesPage.getByLabel('Source 2 name').fill('Email follow-up');
  await sourcesPage.getByLabel('Text from Email follow-up').fill('The project budget is ₹40,000 and launch by 15 March 2027.');
  const namedSources = sourcesPage.locator('section[aria-labelledby="named-sources-heading"]');
  await namedSources.scrollIntoViewIfNeeded();
  await namedSources.screenshot({ path: `${SHOTS}/10-named-sources.png` });
  await sourcesContext.close();

  // ---------- Scope Guard ----------
  const scopeContext = await browser.newContext({
    viewport: { width: 1440, height: 960 },
    deviceScaleFactor: 1,
    extraHTTPHeaders: { 'x-forwarded-for': '203.0.113.200' },
  });
  const scopePage = await scopeContext.newPage();
  await scopePage.goto(BASE_URL);
  await scopePage.locator('#client-request').fill('We need a 5-page website with a contact form. The project budget is ₹40,000. Launch by 15 March 2027.');
  await scopePage.getByTestId('analyze-button').click();
  await scopePage.getByTestId('review-workspace').waitFor();
  const scope = scopePage.getByTestId('scope-guard');
  await scope.getByTestId('mark-as-agreed').click();
  await scope.getByTestId('scope-followup-input').fill('Can you also add a blog and deliver one week earlier?');
  await scope.getByTestId('check-followup').click();
  await scope.getByTestId('scope-followup-report').waitFor();
  await scope.scrollIntoViewIfNeeded();
  await scope.screenshot({ path: `${SHOTS}/11-scope-guard-review.png` });
  await scope.getByTestId('approve-followup').click();
  await scope.getByTestId('view-version-2').click();
  await scope.screenshot({ path: `${SHOTS}/12-scope-guard-version2.png` });
  await scopeContext.close();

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
