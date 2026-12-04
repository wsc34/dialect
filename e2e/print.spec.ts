/**
 * Print (WBS 4.3.1, FR-92, D-035): the tree prints fully expanded and without controls, each
 * page prints as a section with its content, tables print whole, and colours are light even on
 * a dark system. Diagrams' start state and step list follow in 6.3.1.
 */
import type { Page } from '@playwright/test';
import { pdfText, squash } from './support/pdf-text.js';
import { expect, test } from './support/harness.js';

const PAGE_ID = 'aqa-7517_4-7-fundamentals-of-computer-organisation-and-architecture';

/** Print media, after the events a real print sends (emulation alone does not send them). */
async function printView(page: Page): Promise<void> {
  await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
  await page.emulateMedia({ media: 'print' });
}

test.beforeEach(async ({ page, guard }) => {
  void guard;
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/demo/index.html');
});

test('pages print as sections with their content, and the open card does not', async ({ page }) => {
  const tree = page.locator('#g-aqa-7517 dl-tree');
  await tree.scrollIntoViewIfNeeded();
  await tree.locator('.dl-has-page .dl-label').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await printView(page);
  await expect(page.locator('dialog.dl-card')).toBeHidden();
  const section = page.locator(`[id="${PAGE_ID}"] > section.dl-page`);
  await expect(section).toBeVisible();
  await expect(section.getByText('Some content inside.')).toBeVisible();
  await expect(section.locator('.dl-table')).toBeVisible();
  // Each id exists once while printing: the open card's copy is set aside (A2-13).
  const duplicates = await page.evaluate(() => {
    const seen = new Map<string, number>();
    for (const el of document.querySelectorAll('[id]')) seen.set(el.id, (seen.get(el.id) ?? 0) + 1);
    return [...seen].filter(([, n]) => n > 1).map(([id]) => id);
  });
  expect(duplicates).toEqual([]);
  // After printing, the content goes back into its template, and the card gets its content back.
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => dispatchEvent(new Event('afterprint')));
  expect(await section.evaluate((s) => s.childNodes.length)).toBe(0);
  await expect(page.getByRole('dialog').getByText('Some content inside.')).toBeVisible();
});

test('the tree prints fully expanded, without chevrons', async ({ page }) => {
  const tree = page.locator('#g-deep-tree dl-tree').first();
  await tree.scrollIntoViewIfNeeded();
  await expect(tree).toHaveAttribute('data-dl-ready', '');
  const hidden = tree.locator('ul[hidden] li');
  expect(await hidden.count()).toBeGreaterThan(0); // open=1 leaves groups collapsed on screen
  await printView(page);
  for (const item of await hidden.all()) await expect(item).toBeVisible();
  await expect(tree.locator('.dl-disclosure').first()).toBeHidden();
});

test('colours print light on a dark system, and tables print whole', async ({ page }) => {
  await printView(page);
  const paper = await page
    .locator('.dl-document')
    .first()
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(paper).toBe('rgb(251, 250, 247)');
  const forced = await page.locator('#g-forced-theme .dl-theme').evaluate((el) => getComputedStyle(el).color);
  expect(forced).toBe('rgb(29, 34, 44)'); // light ink, though the document forces dark on screen
  await page.setViewportSize({ width: 700, height: 900 });
  const wide = page.getByRole('group', { name: /^Table: Mnemonic/ });
  const fits = await wide.evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
  expect(fits).toBe(true);
});

test('a PDF of the reference sample holds the card page and the tree (FR-92)', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'page.pdf() is Chromium-only');
  const text = pdfText(await page.pdf({ format: 'A4' }));
  for (const expected of [
    '4.14 Non-exam assessment',
    '4.7 Fundamentals of computer organisation and architecture',
    'Some content inside.',
  ]) {
    expect(text).toContain(squash(expected));
  }
  // The card content went back into its template after printing.
  expect(await page.locator(`[id="${PAGE_ID}"] > section.dl-page`).evaluate((s) => s.childNodes.length)).toBe(
    0,
  );
});
