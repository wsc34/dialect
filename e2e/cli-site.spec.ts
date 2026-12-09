/**
 * `dialect build <folder> --site` (WBS 7.2.2, FR-85, D-041, D-111): the demo site, built by the
 * real CLI and served with the strict CSP as a header, has no CSP violation, loads nothing from
 * another origin, and its rewritten links work, including a deep link to a card on another page.
 *
 * Needs `pnpm build` first (it runs packages/cli/bin/dialect.js).
 */
import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { expect, expectAccessible, test } from './support/harness.js';
import { openFromTree } from './support/tree.js';

// One build per browser project: the projects run at the same time.
let OUT = '';
test.beforeAll(({ browserName }) => {
  OUT = `e2e/.out/site-${browserName}`;
  rmSync(OUT, { recursive: true, force: true });
  execFileSync(process.execPath, ['packages/cli/bin/dialect.js', 'build', 'demo/site', '--site', '-o', OUT], {
    stdio: 'pipe',
  });
});
test.describe.configure({ mode: 'serial' });

test('the pages work under script-src self, and their links between files work (FR-85)', async ({ page }) => {
  const response = await page.goto(`/${OUT}/index.html?csp=strict`);
  expect(response?.headers()['content-security-policy']).toContain("script-src 'self'");
  await expect(page).toHaveTitle('Revision notes');

  await page.getByRole('link', { name: 'The processor', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/${OUT}/topics/processor\\.html$`));
  await expect(page).toHaveTitle('The processor');

  const tree = page.locator('dl-tree');
  await expect(tree).toHaveAttribute('data-dl-ready', '');
  await openFromTree(tree, 'The processor');
  const card = page.getByRole('dialog', { name: 'The processor' });
  await expect(card).toBeVisible();
  await expect(card.locator('dl-animation')).toHaveAttribute('data-dl-ready', '');
  await expect(card.locator('dl-diagram svg').first()).toBeVisible();
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].filter((f) => f.status === 'loaded').length;
  });
  expect(fonts).toBeGreaterThan(0); // from ../_dialect/fonts/, same origin
  await expectAccessible(page);
  await page.keyboard.press('Escape');

  await page.getByRole('link', { name: 'how to read these notes' }).click();
  await expect(page).toHaveTitle('How to read these notes');
  await page.getByRole('link', { name: 'the contents' }).click();
  await expect(page).toHaveTitle('Revision notes');
});

test('a link to a card on another page opens it there (FR-85, FR-36)', async ({ page }) => {
  await page.goto(`/${OUT}/index.html?csp=strict`);
  await page.getByRole('link', { name: 'The processor card, opened directly' }).click();
  // The runtime writes the card's canonical deep link (FR-36).
  await expect(page).toHaveURL(/topics\/processor\.html#page=the-processor$/);
  await expect(page.getByRole('dialog', { name: 'The processor' })).toBeVisible();
});
