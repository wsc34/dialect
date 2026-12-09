/**
 * The public gallery (WBS 7.3.1, FR-88, D-114), built by the CLI: every sample page works under
 * the strict CSP header, passes axe, shows its Markdown source, and links back to the index.
 *
 * Needs `pnpm build` first: it builds the gallery into dist/gallery/ with the CLI.
 */
import { readFileSync } from 'node:fs';
import { expect, expectAccessible, scrollThrough, test } from './support/harness.js';

const SAMPLES = ['aqa-7517', 'fetch-decode-execute', 'network-packet', 'bubble-sort', 'pipeline'];

test('the index lists the five samples of brief §8 and links to their pages (FR-88)', async ({ page }) => {
  await page.goto('/dist/gallery/index.html?csp=strict');
  await expect(page).toHaveTitle('Dialect gallery');
  const links = page.getByRole('main').getByRole('listitem').getByRole('link');
  await expect(links).toHaveCount(SAMPLES.length);
  expect(await links.evaluateAll((as) => as.map((a) => a.getAttribute('href')))).toEqual(
    SAMPLES.map((s) => `${s}.html`),
  );
  await expectAccessible(page);
});

for (const name of SAMPLES) {
  test(`${name}: works, shows its source and passes axe (FR-88)`, async ({ page }) => {
    await page.goto(`/dist/gallery/${name}.html?csp=strict`);
    await scrollThrough(page);
    for (const el of await page.locator('dl-tree, dl-diagram').all())
      await expect(el).toHaveAttribute('data-dl-ready', '');
    const source = page.locator('pre > code.language-markdown');
    const firstLine = readFileSync(`demo/fixtures/${name}.md`, 'utf8').split('\n')[0] ?? '';
    await expect(source).toContainText(firstLine);
    await expect(source).toContainText('```diagram');
    await expectAccessible(page);
    await page.getByRole('link', { name: 'Back to the gallery' }).click();
    await expect(page).toHaveTitle('Dialect gallery');
  });
}
