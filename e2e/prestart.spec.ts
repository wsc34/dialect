/**
 * Before the runtime starts (WBS 8.1.2, D-122): with scripting on, trees and card pages begin in
 * about their started shape, so nothing shifts when the runtime starts. If the runtime never runs,
 * everything shows after 4 s; an element that fails to start shows in full; without scripting,
 * and in print, everything shows at once.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './support/harness.js';

const deepNode = (page: Page) =>
  page.locator('#g-deep-tree .dl-tree > ul > li > ul > li > ul > li > ul .dl-label').first(); // beyond open=2;
const pageSection = (page: Page) => page.locator('#g-aqa-7517 dl-page section.dl-page').first();

/** The developer harness with its runtime blocked: what a host page without the runtime shows. */
async function withoutRuntime(page: Page): Promise<void> {
  await page.route('**/dialect.js', (route) => route.abort());
  await page.goto('/demo/index.html');
}

test('with the runtime blocked, deep levels and card pages wait, then show after 4 s', async ({ page }) => {
  await withoutRuntime(page);
  await expect(page.locator('html')).not.toHaveClass(/dl-js/);
  await deepNode(page).scrollIntoViewIfNeeded();
  await expect(deepNode(page)).toBeHidden();
  await expect(pageSection(page)).toBeHidden();
  await expect(deepNode(page)).toBeVisible({ timeout: 6000 });
  await expect(pageSection(page)).toBeVisible();
});

test('an element that failed to start shows in full at once', async ({ page }) => {
  await withoutRuntime(page);
  await page
    .locator('#g-deep-tree dl-tree')
    .first()
    .evaluate((t) => t.setAttribute('data-dl-failed', ''));
  await page
    .locator('#g-aqa-7517 dl-page')
    .first()
    .evaluate((p) => p.setAttribute('data-dl-failed', ''));
  await deepNode(page).scrollIntoViewIfNeeded();
  await expect(deepNode(page)).toBeVisible({ timeout: 1000 });
  await expect(pageSection(page)).toBeVisible({ timeout: 1000 });
});

test('in print, everything shows at once, runtime or not', async ({ page }) => {
  await withoutRuntime(page);
  await page.emulateMedia({ media: 'print' });
  await expect(deepNode(page)).toBeVisible({ timeout: 1000 });
  await expect(pageSection(page)).toBeVisible({ timeout: 1000 });
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('everything shows at once (FR-93)', async ({ page }) => {
    await page.goto('/demo/index.html');
    await expect(deepNode(page)).toBeVisible({ timeout: 1000 });
    await expect(pageSection(page)).toBeVisible({ timeout: 1000 });
  });
});
