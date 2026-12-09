/**
 * The blueprint diagram style (D-120): a document that asks for it draws its diagrams, tree chart
 * and cards on the blue sheet; print and forced colours keep the classic style; other documents
 * are unchanged.
 */
import { expect, expectAccessible, scrollThrough, test } from './support/harness.js';
import { openFromTree } from './support/tree.js';

const SHEET = 'rgb(18, 61, 106)'; // --dl-paper in blueprint
const SURFACE = 'rgb(22, 73, 125)'; // --dl-surface in blueprint

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/demo/index.html#g-diagram-style');
  await scrollThrough(page);
});

const svg = (page: import('@playwright/test').Page) =>
  page.locator('#g-diagram-style .dl-figure-drawn svg').first();
const bg = (l: import('@playwright/test').Locator) => l.evaluate((e) => getComputedStyle(e).backgroundColor);
const fill = (l: import('@playwright/test').Locator) => l.evaluate((e) => getComputedStyle(e).fill);

test('draws the diagram and tree chart of a blueprint document on the blue sheet', async ({ page }) => {
  await expect(page.locator('#g-diagram-style .dl-style-blueprint')).toHaveCount(1);
  expect(await bg(svg(page))).toBe(SHEET);
  expect(await fill(svg(page).locator('.dl-element > rect').first())).toBe(SURFACE);
  const container = svg(page).locator('.dl-container > rect').first();
  expect(await container.evaluate((e) => getComputedStyle(e).strokeDasharray)).toMatch(/^6(px)?,? 4(px)?$/);
  expect(await bg(page.locator('#g-diagram-style .dl-chart-view'))).toBe(SHEET);
  await expectAccessible(page, '#g-diagram-style');
});

test('a card opened from it draws its diagram the same way', async ({ page }) => {
  const tree = page.locator('#g-diagram-style dl-tree');
  await expect(tree).toHaveAttribute('data-dl-ready', '');
  await openFromTree(tree, 'The processor in detail');
  const dialog = page.locator('dialog.dl-card');
  await expect(dialog).toHaveClass(/\bdl-style-blueprint\b/);
  const cardSvg = dialog.locator('svg.dl-diagram-svg');
  await expect(cardSvg).toBeVisible();
  expect(await bg(cardSvg)).toBe(SHEET);
  await expectAccessible(page, 'dialog.dl-card');
});

test('other documents keep the classic style, and so do cards from them', async ({ page }) => {
  const classic = page.locator('#g-fetch-decode-execute .dl-figure-drawn svg').first();
  await classic.scrollIntoViewIfNeeded();
  expect(await bg(classic)).not.toBe(SHEET);
  const tree = page.locator('#g-aqa-7517 dl-tree');
  await tree.scrollIntoViewIfNeeded();
  await expect(tree).toHaveAttribute('data-dl-ready', '');
  await openFromTree(tree, '4.7 Fundamentals of computer organisation and architecture');
  await expect(page.locator('dialog.dl-card')).not.toHaveClass(/dl-style-blueprint/);
});

test('in print the drawings use the classic style (no ink-heavy sheet)', async ({ page }) => {
  await page.emulateMedia({ media: 'print' });
  expect(await bg(svg(page))).not.toBe(SHEET);
  expect(await fill(svg(page).locator('.dl-element > rect').first())).not.toBe(SURFACE);
});

test('forced colours use the system colours, not the blueprint ones', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'forced colours are emulated in Chromium only');
  await page.emulateMedia({ forcedColors: 'active' });
  expect(await bg(svg(page))).not.toBe(SHEET);
  expect(await fill(svg(page).locator('.dl-element > rect').first())).not.toBe(SURFACE);
});
