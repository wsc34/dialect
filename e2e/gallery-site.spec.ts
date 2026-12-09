/**
 * The public gallery (WBS 7.3.1, 7.3.2; FR-88; D-114, D-116), built by the CLI: every sample page
 * works under the strict CSP header, passes axe, shows its Markdown source, and links back to the
 * index; every edge case shows its fallback and its diagnostics in the --dev panel.
 *
 * Needs `pnpm build` first: it builds the gallery into dist/gallery/ with the CLI.
 */
import { readFileSync } from 'node:fs';
import { expect, expectAccessible, scrollThrough, test } from './support/harness.js';

const SAMPLES = ['aqa-7517', 'fetch-decode-execute', 'network-packet', 'bubble-sort', 'pipeline'];

/** The edge cases of brief §8 (WBS 7.3.2), each with a diagnostic code its --dev panel must show. */
const EDGE_CASES: Record<string, string | undefined> = {
  'orphan-page': 'DL0303',
  'duplicate-pages': 'DL0302',
  'animation-binding': 'DL0502',
  routing: 'DL0602',
  'animation-edge-cases': 'DL0508',
  'diagram-edge-cases': 'DL0401',
  'deep-tree': undefined,
};

test('the index lists the five samples of brief §8 and links to their pages (FR-88)', async ({ page }) => {
  await page.goto('/dist/gallery/index.html?csp=strict');
  await expect(page).toHaveTitle('Dialect gallery');
  const links = page.getByRole('main').getByRole('listitem').getByRole('link');
  expect(await links.evaluateAll((as) => as.map((a) => a.getAttribute('href')))).toEqual([
    ...SAMPLES.map((s) => `${s}.html`),
    ...Object.keys(EDGE_CASES).map((s) => `edge-cases/${s}.html`),
    'edge-cases/without-dialect.html',
  ]);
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

for (const [name, code] of Object.entries(EDGE_CASES)) {
  test(`edge case ${name}: falls back readably, reports ${code ?? 'nothing'}, passes axe`, async ({
    page,
  }) => {
    await page.goto(`/dist/gallery/edge-cases/${name}.html?csp=strict`);
    await scrollThrough(page);
    for (const el of await page.locator('dl-tree, dl-diagram').all())
      await expect(el).toHaveAttribute('data-dl-ready', '');
    const panel = page.locator('details.dl-dev');
    if (code) await expect(panel).toContainText(code);
    else await expect(panel.locator('summary')).toHaveText('Dialect: no problems found');
    await expect(page.locator('pre > code.language-markdown')).toContainText(
      readFileSync(`demo/fixtures/${name}.md`, 'utf8').split('\n')[0] ?? '',
    );
    await expectAccessible(page);
    await page.getByRole('link', { name: 'Back to the gallery' }).click();
    await expect(page).toHaveTitle('Dialect gallery');
  });
}

test('the reference sample without Dialect: fences are code, pages are text (brief §8)', async ({ page }) => {
  await page.goto('/dist/gallery/edge-cases/without-dialect.html?csp=strict');
  await expect(page.locator('dl-tree, dl-diagram, dl-animation, dialog')).toHaveCount(0);
  await expect(page.locator('details.dl-dev')).toHaveCount(0);
  await expect(page.locator('pre > code.language-text').first()).toContainText('4.7');
  await expect(page.getByRole('main')).toContainText(':::page');
  await expectAccessible(page);
  await page.getByRole('link', { name: 'The same file with Dialect' }).click();
  await expect(page.locator('dl-tree')).toHaveAttribute('data-dl-ready', '');
});
