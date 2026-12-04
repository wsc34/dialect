/**
 * Card stack (WBS 3.3.2, FR-31): a page opened from inside a card stacks on top with a Back
 * control; Back shows the card below; Close closes the whole stack.
 */
import type { Page } from '@playwright/test';
import { expect, expectAccessible, test } from './support/harness.js';
import { openFromTree, treeNode } from './support/tree.js';

const SAMPLE = '#g-nested-pages';
const OUTER = '4.7 Fundamentals of computer organisation and architecture';
const INNER = '4.7.1 Internal hardware components of a computer';
const OTHER = '4.7.3 The processor and its components';

const tree = (page: Page) => page.locator(`${SAMPLE} dl-tree`);
const item = (page: Page, name: string) => treeNode(tree(page), name);
const dialog = (page: Page) => page.getByRole('dialog');

async function open(page: Page, name: string): Promise<void> {
  await tree(page).scrollIntoViewIfNeeded();
  await expect(tree(page)).toHaveAttribute('data-dl-ready', '');
  await openFromTree(tree(page), name);
  await expect(page.getByRole('dialog', { name })).toBeVisible();
}

test.beforeEach(async ({ page, guard }) => {
  void guard;
  await page.goto('/demo/index.html');
});

test('nested pages are cards too, and their content waits in the template', async ({ page }) => {
  await tree(page).scrollIntoViewIfNeeded();
  await expect(tree(page)).toHaveAttribute('data-dl-ready', '');
  // In the chart, the inner pages are shown once 4.7 is in focus (FR-25).
  await tree(page)
    .getByRole('button', { name: `${OUTER}, 2 inside` })
    .click();
  await expect(item(page, INNER)).toHaveAttribute('aria-haspopup', 'dialog');
  await expect(item(page, OTHER)).toHaveAttribute('aria-haspopup', 'dialog');
  await expect(page.locator(`${SAMPLE} .g-output`).getByText('The instruction being decoded')).toHaveCount(0);
  await open(page, INNER);
  await expect(dialog(page).getByRole('button', { name: /^Back/ })).toBeHidden();
});

test('opens a nested page on top, and Back returns to the card below (FR-31)', async ({ page }) => {
  await open(page, OUTER);
  const card = dialog(page);
  await expect(card.getByRole('button', { name: /^Back/ })).toBeHidden();
  // The nested pages show as links, not inline.
  await expect(card.getByRole('link', { name: INNER })).toHaveAttribute('aria-haspopup', 'dialog');
  await expect(card.getByRole('table')).toHaveCount(0);

  await card.getByRole('link', { name: INNER }).click();
  await expect(page.getByRole('dialog', { name: INNER })).toBeVisible();
  await expect(card.getByRole('heading', { name: INNER })).toBeFocused();
  await expect(page.locator('dialog.dl-card')).toHaveCount(1);

  await card.getByRole('button', { name: `Back to ${OUTER}` }).click();
  await expect(page.getByRole('dialog', { name: OUTER })).toBeVisible();
  await expect(card.getByRole('link', { name: INNER })).toBeFocused();
  await expect(card.getByRole('button', { name: /^Back/ })).toBeHidden();
});

test('the keyboard opens a nested page and goes back', async ({ page }) => {
  await open(page, OUTER);
  await page.keyboard.press('Tab'); // Close
  await page.keyboard.press('Tab'); // the card body (it scrolls)
  await page.keyboard.press('Tab'); // links too, in every engine (the card moves focus itself)
  await expect(dialog(page).getByRole('link', { name: INNER })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: INNER })).toBeVisible();
  await page.keyboard.press('Shift+Tab'); // Back comes just before the title
  await expect(dialog(page).getByRole('button', { name: /^Back/ })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: OUTER })).toBeVisible();
});

for (const how of ['Close', 'Escape'] as const) {
  test(`${how} closes the whole stack and returns focus to the tree item (FR-31)`, async ({ page }) => {
    await open(page, OUTER);
    await dialog(page).getByRole('link', { name: OTHER }).click();
    await expect(page.getByRole('dialog', { name: OTHER })).toBeVisible();
    if (how === 'Close') await dialog(page).getByRole('button', { name: 'Close' }).click();
    else await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(item(page, OUTER)).toBeFocused();
    // Opening again starts a new stack.
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: OUTER })).toBeVisible();
    await expect(dialog(page).getByRole('button', { name: /^Back/ })).toBeHidden();
  });
}

test('a stacked card meets WCAG 2.2 AA', async ({ page }) => {
  await open(page, OUTER);
  await dialog(page).getByRole('link', { name: OTHER }).click();
  await expect(page.getByRole('dialog', { name: OTHER })).toBeVisible();
  await expectAccessible(page, 'dialog.dl-card');
});
