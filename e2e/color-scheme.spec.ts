/**
 * FR-91, D-034: the colour scheme follows the system unless the document forces one.
 * (Front matter sets the class in 4.1.2; here the class is set directly.)
 */
import type { Page } from '@playwright/test';
import { expect, test } from './support/harness.js';

const LIGHT_PAPER = 'rgb(251, 250, 247)';
const DARK_PAPER = 'rgb(19, 21, 26)';
const paper = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.querySelector('.dl-document') as Element).backgroundColor);

const cases = [
  { system: 'light', expected: LIGHT_PAPER, forcedClass: 'dl-theme-dark', forced: DARK_PAPER },
  { system: 'dark', expected: DARK_PAPER, forcedClass: 'dl-theme-light', forced: LIGHT_PAPER },
] as const;

for (const { system, expected, forcedClass, forced } of cases) {
  test(`follows a ${system} system and can be forced the other way`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: system });
    await page.goto('/demo/index.html');
    expect(await paper(page)).toBe(expected);
    await page.evaluate((c) => document.documentElement.classList.add(c), forcedClass);
    expect(await paper(page)).toBe(forced);
  });
}
