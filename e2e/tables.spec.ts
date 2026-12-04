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

test('a table is a tab stop only while it scrolls (A3-08)', async ({ page, guard }) => {
  void guard;
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/demo/index.html');
  /** Each table group's [is a tab stop, overflows]. */
  const states = () =>
    page
      .locator('.dl-table')
      .evaluateAll((groups) =>
        groups.map((g) => [g.getAttribute('tabindex') === '0', g.scrollWidth > g.clientWidth + 1]),
      );
  const agree = async () => {
    const all = await states();
    expect(all.length).toBeGreaterThanOrEqual(3);
    for (const [stop, overflows] of all) expect(stop).toBe(overflows);
  };
  await expect.poll(async () => (await states()).some(([stop]) => !stop)).toBe(true);
  await agree();
  await page.setViewportSize({ width: 320, height: 800 });
  await expect.poll(async () => (await states()).every(([stop, over]) => stop === over)).toBe(true);
  await agree();
  // In a card: the reference card's small table fits, so it is not a stop.
  await page.setViewportSize({ width: 1280, height: 800 });
  const host = page.locator('#g-aqa-7517 dl-tree');
  await host.scrollIntoViewIfNeeded();
  await host.locator('.dl-has-page .dl-label').click();
  await expect(page.getByRole('dialog').locator('.dl-table')).not.toHaveAttribute('tabindex');
});

test('a table embedded without the .dl-document wrapper keeps its alignment and styles (A3-01)', async ({
  page,
  guard,
}) => {
  void guard;
  await page.goto('/e2e/fixtures/embedded-table.html');
  const group = page.getByRole('group', { name: 'Table: Register, Width' });
  await expect(group.getByRole('cell', { name: '16' })).toHaveCSS('text-align', 'right');
  await expect(group.getByRole('columnheader', { name: 'Width' })).toHaveCSS('text-align', 'right');
  await expect(group.getByRole('cell', { name: 'PC' })).toHaveCSS('padding-left', '16px');
  await expect(group.getByRole('columnheader', { name: 'Register' })).toHaveCSS(
    'background-color',
    'rgb(241, 239, 232)',
  );
  await expectAccessible(page);
});

test('a table that fits has no scroll shade: its group is no wider than the table', async ({
  page,
  guard,
}) => {
  void guard;
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/demo/index.html');
  const sizes = await page.locator('.dl-table').evaluateAll((groups) =>
    groups.map((g) => ({
      group: g.clientWidth,
      table: Math.round(g.querySelector('table')?.getBoundingClientRect().width ?? 0),
      overflows: g.scrollWidth > g.clientWidth + 1,
    })),
  );
  for (const s of sizes.filter((x) => !x.overflows))
    expect(Math.abs(s.group - s.table)).toBeLessThanOrEqual(1);
  expect(sizes.some((x) => !x.overflows)).toBe(true);
});
