/**
 * Deep links and history (WBS 3.3.3, FR-32): `#page=<slug>` opens the card on load; every open
 * card is a history entry, so browser Back closes it (or steps down the stack) and Forward
 * reopens it.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './support/harness.js';
import { openFromTree, treeNode } from './support/tree.js';

const GALLERY = '/demo/index.html';
const TITLE = '4.7 Fundamentals of computer organisation and architecture';
const PAGE_ID = 'aqa-7517_4-7-fundamentals-of-computer-organisation-and-architecture';
const OUTER = 'nested-pages_4-7-fundamentals-of-computer-organisation-and-architecture';
const INNER_TITLE = '4.7.1 Internal hardware components of a computer';
const INNER = 'nested-pages_4-7-1-internal-hardware-components-of-a-computer';

const hash = (page: Page) => page.evaluate(() => location.hash);
const treeItem = (page: Page, sample: string, name: string) =>
  treeNode(page.locator(`${sample} dl-tree`), name);

test.beforeEach(({ guard }) => {
  void guard;
});

test('loading with #page= opens the card; closing it clears the link (FR-32, D-070)', async ({ page }) => {
  await page.goto(`${GALLERY}#page=${PAGE_ID}`);
  const dialog = page.getByRole('dialog', { name: TITLE });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { name: TITLE })).toBeFocused();
  const entries = await page.evaluate(() => history.length);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await hash(page)).toBe('');
  expect(await page.evaluate(() => history.length)).toBe(entries); // no entries added
  expect(new URL(page.url()).pathname).toBe(GALLERY);
  await expect(treeItem(page, '#g-aqa-7517', TITLE)).toBeFocused();
});

// A4-01: the page's node is in a chart that has not started (off-screen), or is not shown until
// the chart moves to it (two levels down; a node with children and a page).
for (const [id, name] of [
  ['tree-chart_registers', 'Registers'],
  ['tree-chart_software', 'Software'],
  [INNER, INNER_TITLE],
] as const) {
  test(`after a deep link to ${id}, closing the card returns focus to its node in the chart`, async ({
    page,
  }) => {
    await page.goto(`${GALLERY}#page=${id}`);
    await expect(page.getByRole('dialog', { name })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const focused = page.locator(':focus');
    await expect(focused).toHaveClass(/dl-chart-node/);
    await expect(focused).toHaveAttribute('data-dl-target', id);
    await expect(focused).toBeInViewport();
  });
}

test('after a deep-link load, a card opened on top is one Back away', async ({ page }) => {
  await page.goto(`${GALLERY}#page=${OUTER}`);
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('link', { name: INNER_TITLE }).click();
  await expect(page.getByRole('dialog', { name: INNER_TITLE })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog', { name: TITLE })).toBeVisible();
  await dialog.getByRole('link', { name: INNER_TITLE }).click();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await hash(page)).toBe('');
});

test('a nested page deep link opens that card alone', async ({ page }) => {
  await page.goto(`${GALLERY}#page=${INNER}`);
  await expect(page.getByRole('dialog', { name: INNER_TITLE })).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('button', { name: /^Back/ })).toBeHidden();
});

test('an unknown slug opens nothing', async ({ page }) => {
  await page.goto(`${GALLERY}#page=no-such-page`);
  await page.waitForTimeout(200);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('opening from the tree adds a history entry; Back closes, Forward reopens', async ({ page }) => {
  await page.goto(GALLERY);
  const tree = page.locator('#g-aqa-7517 dl-tree');
  await tree.scrollIntoViewIfNeeded();
  await expect(tree).toHaveAttribute('data-dl-ready', '');
  const item = treeItem(page, '#g-aqa-7517', TITLE);
  await item.locator('.dl-label').click();
  await expect(page.getByRole('dialog', { name: TITLE })).toBeVisible();
  expect(await hash(page)).toBe(`#page=${PAGE_ID}`);
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await hash(page)).toBe('');
  await expect(item).toBeFocused();
  await page.goForward();
  await expect(page.getByRole('dialog', { name: TITLE })).toBeVisible();
});

test('browser Back steps down the card stack, and Close leaves no card entries', async ({ page }) => {
  await page.goto(GALLERY);
  const tree = page.locator('#g-nested-pages dl-tree');
  await tree.scrollIntoViewIfNeeded();
  await expect(tree).toHaveAttribute('data-dl-ready', '');
  const item = await openFromTree(tree, TITLE);
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('link', { name: INNER_TITLE }).click();
  await expect(page.getByRole('dialog', { name: INNER_TITLE })).toBeVisible();
  expect(await hash(page)).toBe(`#page=${INNER}`);
  // The link inside the card is itself a deep link.
  await page.goBack();
  await expect(page.getByRole('dialog', { name: TITLE })).toBeVisible();
  expect(await hash(page)).toBe(`#page=${OUTER}`);
  await expect(dialog.getByRole('link', { name: INNER_TITLE })).toHaveAttribute('href', `#page=${INNER}`);
  await expect(dialog.getByRole('link', { name: INNER_TITLE })).toBeFocused();

  await dialog.getByRole('link', { name: INNER_TITLE }).click();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await hash(page)).toBe('');
  await expect(item).toBeFocused();
});

test('typing a #page= link into the address bar opens it', async ({ page }) => {
  await page.goto(GALLERY);
  await page.evaluate((id) => (location.hash = `page=${id}`), PAGE_ID);
  await expect(page.getByRole('dialog', { name: TITLE })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await hash(page)).toBe('');
});
