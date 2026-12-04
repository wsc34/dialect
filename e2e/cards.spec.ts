/**
 * Page cards (WBS 3.3.1): FR-30 (modal card, focus, Esc and Close, focus returns) and FR-35
 * (content held in an inert template until the first open).
 */
import type { Page } from '@playwright/test';
import { expect, expectAccessible, test } from './support/harness.js';
import { openFromTree, treeNode } from './support/tree.js';

const SAMPLE = '#g-aqa-7517';
const TITLE = '4.7 Fundamentals of computer organisation and architecture';
const PAGE_ID = 'aqa-7517_4-7-fundamentals-of-computer-organisation-and-architecture';

async function openCard(page: Page): Promise<void> {
  const host = page.locator(`${SAMPLE} dl-tree`);
  await host.scrollIntoViewIfNeeded();
  await expect(host).toHaveAttribute('data-dl-ready', '');
  await openFromTree(host, TITLE);
  await expect(page.getByRole('dialog', { name: TITLE })).toBeVisible();
}

const trigger = (page: Page) => treeNode(page.locator(`${SAMPLE} dl-tree`), TITLE);

test.beforeEach(async ({ page, guard }) => {
  void guard;
  await page.goto('/demo/index.html');
});

test('holds card content in an inert template until opened (FR-35)', async ({ page }) => {
  const host = page.locator(`[id="${PAGE_ID}"]`);
  await expect(host).toHaveAttribute('data-dl-ready', '');
  expect(await host.locator('section.dl-page').evaluate((s) => s.childNodes.length)).toBe(0);
  expect(
    await host
      .locator('template')
      .evaluate((t) => (t as HTMLTemplateElement).content.querySelector('table') !== null),
  ).toBe(true);
  // Nothing from the card is in the live document.
  await expect(page.locator(`${SAMPLE} .g-output`).getByText('Some content inside.')).toHaveCount(0);
  await expect(page.locator(`${SAMPLE} dl-page dl-diagram`)).toHaveCount(0);
});

test('opens as a modal card with focus on its title (FR-30)', async ({ page }) => {
  const host = page.locator(`${SAMPLE} dl-tree`);
  await host.scrollIntoViewIfNeeded(); // trees start as they come into view
  await expect(trigger(page)).toHaveAttribute('aria-haspopup', 'dialog');
  await openCard(page);
  const dialog = page.getByRole('dialog', { name: TITLE });
  await expect(dialog.getByRole('heading', { name: TITLE })).toBeFocused();
  await expect(dialog.getByText('Some content inside.')).toBeVisible();
  await expect(dialog.getByRole('table')).toBeVisible();
  await expect(dialog.locator('dl-diagram')).toHaveCount(1);
  expect(new URL(page.url()).hash).toBe(`#page=${PAGE_ID}`); // the card took the request (FR-32)
  expect(await page.evaluate(() => document.querySelector('dialog.dl-card')?.matches(':modal'))).toBe(true);
});

test('keeps Tab inside the card (FR-30)', async ({ page }) => {
  await openCard(page);
  for (const key of ['Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Alt+Tab', 'Alt+Shift+Tab']) {
    await page.keyboard.press(key);
    expect(await page.evaluate(() => !!document.activeElement?.closest('dialog.dl-card'))).toBe(true);
  }
});

test('Esc closes the card and returns focus to the tree item (FR-30)', async ({ page }) => {
  await openCard(page);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(trigger(page)).toBeFocused();
});

test('the close button closes the card and returns focus (FR-30)', async ({ page }) => {
  await openCard(page);
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(trigger(page)).toBeFocused();
});

test('a click on the backdrop closes the card', async ({ page }) => {
  await openCard(page);
  await page.mouse.click(5, 5);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(trigger(page)).toBeFocused();
});

test('opens again with fresh content, and the keyboard opens it too', async ({ page }) => {
  await openCard(page);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: TITLE });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('table')).toHaveCount(1);
  await expect(page.locator('dialog.dl-card')).toHaveCount(1); // one dialog, reused
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`an open card meets WCAG 2.2 AA (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await openCard(page);
    await expectAccessible(page, 'dialog.dl-card');
  });
}

test('a text selection dragged out onto the backdrop keeps the card open (A2-01)', async ({ page }) => {
  await openCard(page);
  const text = page.getByRole('dialog').getByText('Some content inside.');
  const box = await text.boundingBox();
  if (!box) throw new Error('no paragraph box');
  await page.mouse.move(box.x + 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(40, 40, { steps: 5 });
  await page.mouse.move(5, 5, { steps: 2 });
  await page.mouse.up();
  await expect(page.getByRole('dialog', { name: TITLE })).toBeVisible();
  // A real click on the backdrop still closes it.
  await page.mouse.click(5, 5);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('an in-page link to a card page opens the card (A2-04)', async ({ page }) => {
  // A prose link of the kind the page would follow without JavaScript.
  await page.locator(`${SAMPLE} .g-output`).evaluate((output, id) => {
    const p = document.createElement('p');
    const a = document.createElement('a');
    a.href = `#${id}`;
    a.textContent = 'See the computer organisation page';
    p.append(a);
    output.prepend(p);
  }, PAGE_ID);
  const link = page.getByRole('link', { name: 'See the computer organisation page' });
  await link.click();
  await expect(page.getByRole('dialog', { name: TITLE })).toBeVisible();
  expect(new URL(page.url()).hash).toBe(`#page=${PAGE_ID}`);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(link).toBeFocused();
});

test('loading with a plain #<page id> opens the card (A2-04)', async ({ page }) => {
  await page.goto(`/demo/index.html#${PAGE_ID}`);
  await expect(page.getByRole('dialog', { name: TITLE })).toBeVisible();
  expect(new URL(page.url()).hash).toBe(`#page=${PAGE_ID}`);
});

test('a page the runtime fails to take still shows inline (A2-03)', async ({ page, guard }) => {
  guard.expectProblems();
  await page.addInitScript(() => {
    Document.prototype.importNode = () => {
      throw new Error('injected fault');
    };
  });
  await page.reload();
  const host = page.locator(`[id="${PAGE_ID}"]`);
  await host.scrollIntoViewIfNeeded();
  await expect(host.getByText('Some content inside.')).toBeVisible();
  await expect(host).not.toHaveAttribute('data-dl-held');
  // The tree item falls back to the in-page jump.
  await trigger(page).locator('.dl-label').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(new URL(page.url()).hash).toBe(`#${PAGE_ID}`);
  expect(guard.consoleErrors.join('\n')).toContain('<dl-page> could not start');
});
