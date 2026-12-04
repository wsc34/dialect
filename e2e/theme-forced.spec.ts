/**
 * Forced theme (WBS 4.1.2, FR-05, D-034): front matter `theme: dark` keeps the document dark on
 * a light system, and its cards too; the rest of the page still follows the system. `theme:
 * light` does the same on a dark system (A3-09). Inside a forced theme the focus ring takes the
 * theme's colours (A3-02) and prose keeps its measure (A3-03).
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

/** The focus ring of the first tree item in `section`, focused from the keyboard. */
async function focusRing(page: Page, section: string): Promise<string> {
  const tree = page.locator(`${section} dl-tree`);
  await tree.scrollIntoViewIfNeeded();
  await expect(tree).toHaveAttribute('data-dl-ready', '');
  const row = tree.getByRole('treeitem').first();
  await row.focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowUp');
  await expect(row).toBeFocused();
  return row.evaluate((el) => getComputedStyle(el).boxShadow);
}

test('inside a forced dark theme the focus ring and the measure follow the theme (A3-02, A3-03)', async ({
  page,
}) => {
  const ring = await focusRing(page, SAMPLE);
  expect(ring).toContain(DARK_PAPER);
  expect(ring).toContain('rgb(132, 180, 242)'); // dark accent
  const measure = await page
    .locator(`${SAMPLE} .dl-theme > p`)
    .first()
    .evaluate((p) => getComputedStyle(p).maxWidth);
  expect(measure).not.toBe('none');
});

test.describe('forced light on a dark system (A3-09)', () => {
  const LIGHT = '#g-forced-light';

  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
    await page.goto('/demo/index.html');
  });

  test('the document, its card and its focus ring stay light; prose keeps its measure', async ({ page }) => {
    expect(await background(page, `${LIGHT} .dl-theme-light`)).toBe(LIGHT_PAPER);
    expect(await background(page, '#g-aqa-7517 .dl-document')).toBe(DARK_PAPER);
    const ring = await focusRing(page, LIGHT);
    expect(ring).toContain(LIGHT_PAPER);
    expect(ring).toContain('rgb(28, 90, 166)'); // light accent
    const measure = await page
      .locator(`${LIGHT} .dl-theme > p`)
      .first()
      .evaluate((p) => getComputedStyle(p).maxWidth);
    expect(measure).not.toBe('none');
    await expectAccessible(page, `${LIGHT} .dl-theme-light`);
    const tree = page.locator(`${LIGHT} dl-tree`);
    await tree
      .getByRole('treeitem', { name: '4.6.2 Classification of programming languages' })
      .locator('.dl-label')
      .click();
    await expect(page.getByRole('dialog')).toBeVisible();
    expect(await background(page, 'dialog.dl-card')).toBe('rgb(255, 255, 255)');
    const close = page.getByRole('dialog').getByRole('button', { name: /close/i });
    // From the keyboard, so the button shows :focus-visible.
    for (let k = 0; k < 6 && !(await close.evaluate((el) => el === document.activeElement)); k++) {
      await page.keyboard.press('Tab');
    }
    await expect(close).toBeFocused();
    expect(await close.evaluate((el) => getComputedStyle(el).boxShadow)).toContain('rgb(28, 90, 166)');
    await expectAccessible(page, 'dialog.dl-card');
  });
});
