/**
 * Forced theme (WBS 4.1.2, FR-05, D-034): front matter `theme: dark` keeps the document dark on
 * a light system, and its cards too; the rest of the page still follows the system.
 */
import type { Page } from '@playwright/test';
import { expect, expectAccessible, test } from './support/harness.js';

const DARK_PAPER = 'rgb(19, 21, 26)';
const DARK_SURFACE = 'rgb(27, 30, 37)';
const LIGHT_PAPER = 'rgb(251, 250, 247)';
const SAMPLE = '#g-forced-theme';
const TITLE = '4.5.4 Binary number system';

const background = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((el) => getComputedStyle(el).backgroundColor);

test.beforeEach(async ({ page, guard }) => {
  void guard;
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.goto('/demo/index.html');
});

test('the document stays dark on a light system, and the page around it does not', async ({ page }) => {
  expect(await background(page, `${SAMPLE} .dl-theme-dark`)).toBe(DARK_PAPER);
  expect(await background(page, '#g-aqa-7517 .dl-document')).toBe(LIGHT_PAPER);
  await page.locator(SAMPLE).scrollIntoViewIfNeeded();
  await expectAccessible(page, `${SAMPLE} .dl-theme-dark`);
});

test('its card is dark too', async ({ page }) => {
  const tree = page.locator(`${SAMPLE} dl-tree`);
  await tree.scrollIntoViewIfNeeded();
  await expect(tree).toHaveAttribute('data-dl-ready', '');
  await tree.getByRole('treeitem', { name: TITLE }).locator('.dl-label').click();
  await expect(page.getByRole('dialog', { name: TITLE })).toBeVisible();
  expect(await background(page, 'dialog.dl-card')).toBe(DARK_SURFACE);
  await expectAccessible(page, 'dialog.dl-card');
  // A card from a document without a forced theme follows the system again.
  await page.keyboard.press('Escape');
  const plain = page.locator('#g-aqa-7517 dl-tree');
  await plain.scrollIntoViewIfNeeded();
  await plain.locator('.dl-has-page .dl-label').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await background(page, 'dialog.dl-card')).toBe('rgb(255, 255, 255)');
});
