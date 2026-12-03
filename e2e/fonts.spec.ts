/**
 * Fonts (WBS 4.1.1, FR-87): the default stylesheet loads the self-hosted faces from the same
 * origin and nowhere else (the guard fails on any other origin); the system-fonts stylesheet
 * loads no font file at all and starts each stack at its system fallback.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './support/harness.js';

const FAMILIES = {
  prose: '.dl-document p',
  ui: '.dl-tree',
};

async function fontsRequested(page: Page, systemFonts: boolean): Promise<string[]> {
  const fonts: string[] = [];
  page.on('request', (r) => {
    if (r.resourceType() === 'font' || r.url().endsWith('.woff2')) fonts.push(new URL(r.url()).pathname);
  });
  if (systemFonts) {
    // The page links dialect.css; serve the system-fonts build in its place.
    await page.route('**/dist/runtime/dialect.css', (route) =>
      route.continue({
        url: route
          .request()
          .url()
          .replace(/dialect\.css$/, 'dialect-system-fonts.css'),
      }),
    );
  }
  await page.goto('/demo/index.html');
  await page.evaluate(() => document.fonts.ready);
  return fonts;
}

const family = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((el) => getComputedStyle(el).fontFamily);

test('the default stylesheet uses the self-hosted faces, from this origin only', async ({ page, guard }) => {
  void guard; // fails the test on any request to another origin
  const fonts = await fontsRequested(page, false);
  expect(fonts.length).toBeGreaterThan(0);
  for (const path of fonts) expect(path).toMatch(/\/dist\/runtime\/fonts\/[a-z0-9-]+\.woff2$/);
  expect(await family(page, FAMILIES.prose)).toMatch(/^"?Dialect Serif"?,/);
  expect(await family(page, FAMILIES.ui)).toMatch(/^"?Dialect Sans"?,/);
});

test('the system-fonts stylesheet loads no font file (--system-fonts)', async ({ page, guard }) => {
  void guard;
  const fonts = await fontsRequested(page, true);
  expect(fonts).toEqual([]);
  expect(await family(page, FAMILIES.prose)).toMatch(/^Charter,/);
  expect(await family(page, FAMILIES.ui)).toMatch(/^system-ui,/);
  expect(await page.evaluate(() => [...document.fonts].length)).toBe(0);
});
