/**
 * Tree chart view (WBS 5.4.3, FR-25, D-069, D-092): the default tree. One node in focus, its
 * parent above, its children below on a rail; a breadcrumb trail; drill-down by click and
 * keyboard, announced in a live region; a column at 320 px; the nested list in print.
 */
import type { Locator, Page } from '@playwright/test';
import { expect, expectAccessible, test } from './support/harness.js';

const REFERENCE = '#g-aqa-7517';
const CHART = '#g-tree-chart';
const NESTED = '#g-nested-pages';

async function chart(page: Page, section: string): Promise<Locator> {
  const host = page.locator(`${section} dl-tree`).first();
  await host.scrollIntoViewIfNeeded();
  await expect(host).toHaveAttribute('data-dl-ready', '');
  return host;
}
const current = (host: Locator) => host.locator('.dl-chart-current');
const node = (host: Locator, name: string | RegExp) =>
  host.locator('.dl-chart-view').getByRole('button', { name });

test.beforeEach(async ({ page, guard }) => {
  void guard;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/demo/index.html');
});

test('the reference tree starts focused on its root, with its 14 children (FR-25)', async ({ page }) => {
  const host = await chart(page, REFERENCE);
  await expect(current(host)).toHaveText('AQA 7517');
  await expect(host.locator('.dl-chart-child')).toHaveCount(14);
  // Only 4.7 opens a page; the other children are plain text, and there is no parent or trail.
  await expect(host.locator('.dl-chart-view button')).toHaveCount(1);
  await expect(node(host, '4.7 Fundamentals of computer organisation and architecture')).toHaveAttribute(
    'aria-haspopup',
    'dialog',
  );
  await expect(host.locator('.dl-chart-trail')).toBeHidden();
  await expect(host.locator('.dl-chart-parent')).toHaveCount(0);
  await expect(host.locator('> .dl-tree')).toBeHidden();
  await expect(host.locator('[style]')).toHaveCount(0);
});

test('drills down, back up through the parent, and jumps through the trail (FR-25)', async ({ page }) => {
  const host = await chart(page, CHART);
  const status = host.locator('.dl-chart-status');
  await expect(current(host)).toHaveText('Computer systems');
  await node(host, 'Hardware, 3 inside').click();
  await expect(current(host)).toHaveText('Hardware');
  await expect(status).toHaveText('Hardware: 3 items, in Computer systems');
  await node(host, 'The processor, 3 inside').click();
  await expect(current(host)).toHaveText('The processor');
  await expect(status).toHaveText('The processor: 3 items, in Hardware');
  const trail = host.getByRole('navigation', { name: 'Path in Computer systems' });
  await expect(trail.getByRole('listitem')).toHaveText(['Computer systems', 'Hardware', 'The processor']);
  await expect(trail.locator('[aria-current="location"]')).toHaveText('The processor');

  // Up one level through the parent node.
  await node(host, 'Hardware, up one level').click();
  await expect(current(host)).toHaveText('Hardware');
  // Down again, then two levels up at once through the trail (by keyboard: a click does not
  // focus a button in WebKit).
  await node(host, 'The processor, 3 inside').click();
  await trail.getByRole('button', { name: 'Computer systems' }).focus();
  await page.keyboard.press('Enter');
  await expect(current(host)).toHaveText('Computer systems');
  await expect(status).toHaveText('Computer systems: 4 items');
  await expect(trail).toBeHidden();
  // Focus is not lost when the trail it was on is rebuilt.
  await expect(host.locator('.dl-chart-view :focus')).toHaveCount(1);
});

test('a node with children and a page is focused first, then opens (FR-25)', async ({ page }) => {
  const host = await chart(page, NESTED);
  const name = '4.7 Fundamentals of computer organisation and architecture';
  await node(host, `${name}, 2 inside`).click();
  await expect(current(host)).toHaveText(new RegExp(`^${name}`));
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await node(host, name).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('heading', { name })).toBeFocused();
});

test('works by keyboard alone, with one tab stop for the nodes (FR-25)', async ({ page }) => {
  const host = await chart(page, CHART);
  const view = host.locator('.dl-chart-view');
  await expect(view.locator('[tabindex="0"]')).toHaveCount(1);
  await view.locator('[tabindex="0"]').focus();
  await expect(page.locator(':focus')).toHaveText(/^Hardware/);
  // Typing moves to a node by its first letters; arrows move among the shown nodes.
  await page.keyboard.press('s');
  await expect(page.locator(':focus')).toHaveText(/^Software/);
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator(':focus')).toHaveText(/^Hardware/);
  await page.keyboard.press('Enter');
  await expect(current(host)).toHaveText('Hardware');
  await page.keyboard.press('End');
  await page.keyboard.press('Home');
  await expect(page.locator(':focus')).toHaveText(/^Computer systems/); // the parent
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter'); // The processor
  await expect(current(host)).toHaveText('The processor');
  // It opens no page, so focus moves on to its first child.
  await expect(page.locator(':focus')).toHaveText(/^Registers/);
  await page.keyboard.press('Space');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.locator(':focus')).toHaveText(/^Registers/);
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`is accessible (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    const host = await chart(page, CHART);
    await expectAccessible(page, CHART);
    await node(host, 'Hardware, 3 inside').click();
    await expectAccessible(page, CHART);
    await chart(page, REFERENCE);
    await expectAccessible(page, REFERENCE);
  });
}

test('at 320 px the children stack in a column and the page never scrolls sideways (FR-25)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  for (const section of [REFERENCE, CHART]) {
    const host = await chart(page, section);
    const boxes = await host
      .locator('.dl-chart-child')
      .evaluateAll((els) =>
        els.map((el) => el.getBoundingClientRect()).map((r) => ({ left: Math.round(r.left), top: r.top })),
      );
    expect(new Set(boxes.map((b) => b.left)).size, section).toBe(1);
    expect(
      boxes.every((b, i) => i === 0 || b.top > (boxes[i - 1]?.top ?? 0)),
      section,
    ).toBe(true);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('moves with a glide, but instantly under reduced motion', async ({ page }) => {
  const host = await chart(page, CHART);
  await node(host, 'Hardware, 3 inside').click();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await node(host, 'Memory, 2 inside').click();
  expect(await page.evaluate(() => document.getAnimations().length)).toBeGreaterThan(0);
});

test('prints as the full nested list (FR-92)', async ({ page }) => {
  const host = await chart(page, CHART);
  await page.emulateMedia({ media: 'print' });
  await expect(host.locator('.dl-chart')).toBeHidden();
  await expect(host.locator('> .dl-tree')).toBeVisible();
  await expect(host.locator('> .dl-tree li')).toHaveCount(17);
});

test('a chart inside a card is one tab stop (A4-03)', async ({ page }) => {
  const host = await chart(page, CHART);
  await node(host, 'Software, 2 inside').click();
  await host.locator('.dl-chart-current').click();
  const dialog = page.getByRole('dialog', { name: 'Software' });
  await expect(dialog).toBeVisible();
  const inner = dialog.locator('dl-tree');
  await expect(inner).toHaveAttribute('data-dl-ready', '');
  await expect(inner.locator('.dl-chart-view button')).toHaveCount(2);
  // Tab from the title: Close, the card body, then the chart's single stop, then round again.
  const stops: string[] = [];
  for (let k = 0; k < 4; k++) {
    await page.keyboard.press('Tab');
    stops.push(
      await page.evaluate(
        () => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.className ?? '',
      ),
    );
  }
  expect(stops.filter((s) => s.includes('inside'))).toEqual(['System software, 2 inside']);
  await expectAccessible(page, 'dialog.dl-card');
});
