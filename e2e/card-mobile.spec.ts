/**
 * Bottom sheet (WBS 3.3.4, FR-33): below 640 px the card is a full-height bottom sheet with a
 * close button and a grab handle; swipe down dismisses it; touch targets are at least 44 x 44.
 */
import type { Page } from '@playwright/test';
import { expect, expectAccessible, test } from './support/harness.js';
import { openFromTree, treeNode } from './support/tree.js';
import { expectTargetSize } from './support/targets.js';

const TITLE = '4.7 Fundamentals of computer organisation and architecture';
const INNER_TITLE = '4.7.1 Internal hardware components of a computer';

async function openSheet(page: Page, sample = '#g-aqa-7517'): Promise<void> {
  const tree = page.locator(`${sample} dl-tree`);
  await tree.scrollIntoViewIfNeeded();
  await expect(tree).toHaveAttribute('data-dl-ready', '');
  await openFromTree(tree, TITLE);
  await expect(page.getByRole('dialog', { name: TITLE })).toBeVisible();
}

const rect = (page: Page, selector: string) =>
  page.locator(selector).evaluate((el) => el.getBoundingClientRect().toJSON() as DOMRect);

for (const width of [320, 390]) {
  test.describe(`at ${width} px`, () => {
    test.use({ viewport: { width, height: 740 } });

    test.beforeEach(async ({ page, guard }) => {
      void guard;
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/demo/index.html');
    });

    test('the card is a full-height bottom sheet (FR-33)', async ({ page }) => {
      await openSheet(page);
      const box = await rect(page, 'dialog.dl-card');
      expect(box.left).toBe(0);
      expect(box.width).toBe(width);
      expect(Math.round(box.bottom)).toBe(740);
      expect(box.height).toBeGreaterThanOrEqual(740 - 16 - 1);
      const radius = await page
        .locator('dialog.dl-card')
        .evaluate((el) => [
          getComputedStyle(el).borderTopLeftRadius,
          getComputedStyle(el).borderBottomLeftRadius,
        ]);
      expect(radius).toEqual(['14px', '0px']);
      await expect(page.locator('.dl-card-handle')).toBeVisible();
      // The page behind never scrolls sideways.
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    });

    test('card controls are at least 44 x 44 px (D-021)', async ({ page }) => {
      await page.goto('/demo/index.html');
      await openSheet(page, '#g-nested-pages');
      await page.getByRole('dialog').getByRole('link', { name: INNER_TITLE }).click();
      await expect(page.getByRole('dialog', { name: INNER_TITLE })).toBeVisible();
      for (const name of ['Close', /^Back to /]) {
        const box = await page.getByRole('dialog').getByRole('button', { name }).boundingBox();
        expect(box?.width).toBeGreaterThanOrEqual(44);
        expect(box?.height).toBeGreaterThanOrEqual(44);
      }
    });

    test('swiping the header down dismisses the sheet; a short swipe springs back', async ({ page }) => {
      await openSheet(page);
      const head = await rect(page, '.dl-card-head');
      const x = head.left + head.width / 2;
      const y = head.top + 12;
      // A short drag: the sheet follows, then returns.
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x, y + 40, { steps: 4 });
      expect((await rect(page, 'dialog.dl-card')).top).toBeGreaterThan(head.top + 30);
      await page.mouse.up();
      await expect(page.getByRole('dialog')).toBeVisible();
      expect(await page.evaluate(() => getSelection()?.toString() ?? '')).toBe('');
      await page.waitForFunction(
        () => !document.querySelector('dialog.dl-card')?.classList.contains('dl-dragging'),
      );
      // A long drag closes it, and focus returns to the tree item. Same spot as the first drag:
      // the first must not have selected text that the second would drag instead.
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x, y + 300, { steps: 8 });
      await page.mouse.up();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(treeNode(page.locator('#g-aqa-7517 dl-tree'), TITLE)).toBeFocused();
    });

    test('the sheet meets WCAG 2.2 AA', async ({ page }) => {
      await openSheet(page);
      await expectAccessible(page, 'dialog.dl-card');
    });
  });
}

test.describe('on a touch phone', () => {
  test.skip(({ browserName }) => browserName === 'firefox', 'Firefox has no mobile emulation');
  test.use({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true });

  test('outline items are at least 44 px tall (D-021)', async ({ page, guard }) => {
    void guard;
    await page.goto('/demo/index.html');
    const tree = page.locator('#g-outline dl-tree').first();
    await tree.scrollIntoViewIfNeeded();
    await expect(tree).toHaveAttribute('data-dl-ready', '');
    const heights = await tree
      .getByRole('treeitem')
      .evaluateAll((items) => items.map((el) => el.getBoundingClientRect().height));
    expect(heights.length).toBe(15);
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(44);
  });

  test('chart nodes and trail buttons are at least 44 px tall (D-021, FR-25)', async ({ page, guard }) => {
    void guard;
    await page.goto('/demo/index.html');
    const tree = page.locator('#g-tree-chart dl-tree');
    await tree.scrollIntoViewIfNeeded();
    await expect(tree).toHaveAttribute('data-dl-ready', '');
    await tree.getByRole('button', { name: 'Hardware, 3 inside' }).tap();
    const heights = await tree
      .locator('.dl-chart-node, .dl-chart-trail button')
      .evaluateAll((items) => items.map((el) => el.getBoundingClientRect().height));
    expect(heights.length).toBe(6);
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(44);
  });

  test('the outline chevron is a 44 x 44 px target (D-021, A2-02)', async ({ page, guard }) => {
    void guard;
    await page.goto('/demo/index.html');
    const tree = page.locator('#g-outline dl-tree').nth(1);
    await tree.scrollIntoViewIfNeeded();
    await expect(tree).toHaveAttribute('data-dl-ready', '');
    const item = tree.getByRole('treeitem', {
      name: '4.7 Fundamentals of computer organisation and architecture',
    });
    await expectTargetSize(item.locator('.dl-disclosure'), 44);
    await expect(item).toHaveAttribute('aria-expanded', 'true');
    const box = await item.locator('.dl-disclosure').boundingBox();
    if (!box) throw new Error('no chevron');
    // A tap near the target's corner expands or collapses; it does not open the card.
    await page.touchscreen.tap(box.x + 2, box.y + box.height - 2);
    await expect(item).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});
