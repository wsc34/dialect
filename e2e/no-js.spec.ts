/**
 * Without JavaScript (WBS 4.3.2, FR-93, D-033): every component built so far leaves all of its
 * text readable. For each gallery fixture, every text node of the compiled output has a box on
 * screen, once the reader has opened any collapsed section (a native `<details>`, which needs no
 * script). Nothing is left in a `<template>`. Diagrams' static SVG follows in 6.3.1; until then a
 * diagram shows its source lists, which this test covers too.
 */
import { readdirSync } from 'node:fs';
import { expect, test } from './support/harness.js';

const FIXTURES = readdirSync('demo/fixtures')
  .filter((f) => f.endsWith('.md'))
  .map((f) => f.slice(0, -3));

test.use({ javaScriptEnabled: false });

test.beforeEach(async ({ page, guard }) => {
  void guard;
  await page.goto('/demo/index.html');
});

for (const fixture of FIXTURES) {
  test(`${fixture}: all text is readable (FR-93)`, async ({ page }) => {
    const output = page.locator(`#g-${fixture} .g-output`);
    await expect(output).toHaveCount(1);
    expect(await output.locator('template').count()).toBe(0);
    // A collapsed section opens from its summary, with no script.
    for (const summary of await output.locator('details:not([open]) > summary').all()) {
      await expect(summary).toBeVisible();
      await summary.click();
    }
    const unreadable = await output.evaluate((root) => {
      const missing: string[] = [];
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        // Format characters such as the word joiner before a card icon have no width.
        const text = node.textContent?.replace(/\p{Cf}/gu, '').trim();
        const parent = node.parentElement;
        if (!text || !parent || parent.closest('script, style')) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        const boxed = [...range.getClientRects()].some((r) => r.width > 0 && r.height > 0);
        const shown = parent.checkVisibility({ visibilityProperty: true, opacityProperty: true });
        if (!boxed || !shown) missing.push(text.slice(0, 60));
      }
      return missing;
    });
    expect(unreadable).toEqual([]);
  });
}

test('the reference sample: tree items, the page and its table are on the page (FR-93)', async ({ page }) => {
  const sample = page.locator('#g-aqa-7517 .g-output');
  for (const text of [
    '4.14 Non-exam assessment',
    'Some content inside.',
    'Bottleneck',
    'Diagram of CPU and Main Memory',
  ]) {
    await expect(sample.getByText(text, { exact: true }).first()).toBeVisible();
  }
  await expect(sample.locator('section.dl-page')).toBeVisible();
  await expect(sample.locator('dialog')).toHaveCount(0);
});
