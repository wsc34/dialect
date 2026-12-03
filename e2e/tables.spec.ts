/**
 * Tables (WBS 4.2.1, FR-40): header scopes, alignment without style attributes (the guard fails
 * on any CSP violation), row headers, and a wide table that scrolls inside a focusable group.
 */
import { expect, expectAccessible, test } from './support/harness.js';

const SAMPLE = '#g-tables';

for (const colorScheme of ['light', 'dark'] as const) {
  test(`tables are styled, aligned and accessible (${colorScheme})`, async ({ page, guard }) => {
    void guard; // a style attribute left in the HTML would be a CSP violation
    await page.emulateMedia({ colorScheme });
    await page.goto('/demo/index.html');
    const first = page.locator(`${SAMPLE} .dl-table`).first();
    await first.scrollIntoViewIfNeeded();
    await expect(page.locator(`${SAMPLE} [style]`)).toHaveCount(0);
    await expect(first.getByRole('rowheader', { name: 'Speed' })).toBeVisible();
    await expect(first.getByRole('columnheader', { name: 'Cache' })).toBeVisible();
    await expect(first.getByRole('cell', { name: 'Terabytes' })).toHaveCSS('text-align', 'right');
    await expect(first.getByRole('cell', { name: 'Megabytes' })).toHaveCSS('text-align', 'center');
    await expectAccessible(page, SAMPLE);
  });
}

test.describe('at 320 px (FR-40)', () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test('a 12-column table scrolls inside its own group, not the page', async ({ page, guard }) => {
    void guard;
    await page.goto('/demo/index.html');
    const group = page.getByRole('group', { name: /^Table: Mnemonic, Opcode/ });
    await group.scrollIntoViewIfNeeded();
    const sizes = await group.evaluate((el) => ({
      client: el.clientWidth,
      scroll: el.scrollWidth,
      page: document.documentElement.scrollWidth,
      viewport: innerWidth,
    }));
    expect(sizes.scroll).toBeGreaterThan(sizes.client);
    expect(sizes.page).toBeLessThanOrEqual(sizes.viewport);
    // Keyboard users reach it and scroll it.
    await group.focus();
    await expect(group).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('End');
    await expect.poll(() => group.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  });
});
