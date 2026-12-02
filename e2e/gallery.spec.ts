/**
 * The dev gallery under a strict CSP, with the runtime loaded (WBS 3.1.2, 3.1.3).
 * Every test also checks for CSP violations, off-origin requests and console errors (harness).
 */
import { expect, expectAccessible, scrollThrough, test } from './support/harness.js';

test.beforeEach(async ({ page, guard }) => {
  void guard; // start watching before the page loads
  await page.goto('/demo/index.html');
});

test('loads the runtime and upgrades every component lazily', async ({ page }) => {
  await expect(page.locator('html')).toHaveClass(/\bdl-js\b/);
  const components = page.locator('dl-tree, dl-page, dl-diagram, dl-animation');
  const total = await components.count();
  expect(total).toBeGreaterThan(10);
  const readyAtStart = await page.locator('[data-dl-ready]').count();
  expect(readyAtStart).toBeLessThan(total); // lazy: off-screen components wait
  await scrollThrough(page);
  await expect(page.locator('[data-dl-ready]')).toHaveCount(total);
});

test('uses the self-hosted fonts', async ({ page }) => {
  const families = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, ''));
  });
  expect(new Set(families)).toEqual(new Set(['Dialect Serif', 'Dialect Sans', 'Dialect Mono']));
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`meets WCAG 2.2 AA in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await scrollThrough(page);
    await expectAccessible(page);
  });
}

test('shows a visible focus indicator (A1-02)', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'WebKit does not Tab to links by default');
  await page.keyboard.press('Tab');
  await expect(page.locator('.g-skip')).toBeFocused();
  await page.keyboard.press('Tab');
  const shadow = await page.evaluate(() => getComputedStyle(document.activeElement as Element).boxShadow);
  expect(shadow).not.toBe('none');
});
