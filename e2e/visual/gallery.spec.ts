/**
 * Visual regression baseline (WBS 3.1.3). Linux only: baselines are made in CI by
 * .github/workflows/visual-baselines.yml and committed under e2e/__screenshots__/.
 */
import type { Page } from '@playwright/test';
import { expect, scrollThrough, test } from '../support/harness.js';
import { openFromTree } from '../support/tree.js';

test.skip(process.platform !== 'linux', 'visual baselines are Linux-only');

/**
 * Opens the gallery with only one fixture's section (and no contents list), so the subject's
 * position, and so its sub-pixel rendering, does not change as fixtures are added.
 */
async function openFixture(page: Page, id: string): Promise<void> {
  await page.goto('/demo/index.html');
  await page.evaluate((keep) => {
    document.querySelector('.g-header nav')?.remove();
    for (const section of document.querySelectorAll('.g-fixture')) if (section.id !== keep) section.remove();
  }, id);
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`reference sample, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 900 });
    await openFixture(page, 'g-aqa-7517');
    await scrollThrough(page);
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('#g-aqa-7517 .g-output')).toHaveScreenshot(`aqa-7517-${colorScheme}.png`);
  });
}

test('reference sample at 768 px (NFR-12)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 768, height: 900 });
  await openFixture(page, 'g-aqa-7517');
  await scrollThrough(page);
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('#g-aqa-7517 .g-output')).toHaveScreenshot('aqa-7517-768.png');
});

for (const width of [320, 1280]) {
  test(`tables at ${width} px (FR-40)`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height: 900 });
    await openFixture(page, 'g-tables');
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('#g-tables .g-output')).toHaveScreenshot(`tables-${width}.png`);
  });
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`diagrams: long labels, wrapped rows and flows, ${colorScheme} (FR-52, FR-53, FR-58)`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 900 });
    for (const id of ['g-diagram-edge-cases', 'g-bus-layout', 'g-network', 'g-pipeline']) {
      await openFixture(page, id);
      await page.evaluate(() => document.fonts.ready);
      const figure = page.locator(`#${id} .dl-figure-drawn`).first();
      await expect(figure).toHaveScreenshot(`${id.slice(2)}-${colorScheme}.png`);
    }
  });
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`animation mid-step: token pills and the highlight ring, ${colorScheme} (FR-73)`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 1280, height: 900 });
    await openFixture(page, 'g-animation-state');
    await page.evaluate(() => document.fonts.ready);
    const animation = page.locator('#g-animation-state dl-animation');
    await animation.scrollIntoViewIfNeeded();
    await expect(animation).toHaveAttribute('data-dl-ready', '');
    // Step 3, halfway: a signal pill and a value pill on the move, and Temp highlighted.
    await animation.evaluate(async (el) => {
      const a = el as HTMLElement & { play(): Promise<void>; pause(): void; position: number };
      void a.play();
      while (a.position < 2) {
        for (const x of document.getAnimations()) x.finish();
        await new Promise((r) => setTimeout(r, 20));
      }
      a.pause();
      for (const x of document.getAnimations()) x.currentTime = 450;
    });
    await expect(page.locator('#g-animation-state .dl-token')).toHaveCount(2);
    // The drawing only, and as paused: by default the screenshot would finish the animations.
    await expect(page.locator('#g-animation-state .dl-diagram-svg')).toHaveScreenshot(
      `animation-mid-step-${colorScheme}.png`,
      { animations: 'allow' },
    );
  });
}

test('forced dark theme on a light system (FR-05)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 900 });
  await openFixture(page, 'g-forced-theme');
  await scrollThrough(page);
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('#g-forced-theme .g-output')).toHaveScreenshot('forced-theme.png');
});

test('forced light theme on a dark system (FR-05, A3-09)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 900 });
  await openFixture(page, 'g-forced-light');
  await scrollThrough(page);
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('#g-forced-light .g-output')).toHaveScreenshot('forced-light.png');
});

for (const width of [320, 1280]) {
  test(`deep tree at ${width} px (FR-24)`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height: 900 });
    await openFixture(page, 'g-deep-tree');
    const host = page.locator('#g-deep-tree dl-tree').first();
    await host.scrollIntoViewIfNeeded();
    await expect(host).toHaveAttribute('data-dl-ready', '');
    await page.evaluate(() => document.fonts.ready);
    await expect(host).toHaveScreenshot(`deep-tree-${width}.png`);
  });
}

for (const width of [320, 1280]) {
  test(`tree chart, two levels down, at ${width} px (FR-25)`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height: 900 });
    await openFixture(page, 'g-tree-chart');
    const host = page.locator('#g-tree-chart dl-tree');
    await host.scrollIntoViewIfNeeded();
    await expect(host).toHaveAttribute('data-dl-ready', '');
    await host.getByRole('button', { name: 'Hardware, 3 inside' }).click();
    await host.getByRole('button', { name: 'The processor, 3 inside' }).click();
    await page.mouse.move(0, 0);
    await page.evaluate(() => document.fonts.ready);
    await expect(host).toHaveScreenshot(`tree-chart-${width}.png`);
  });
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`open card, ${colorScheme} (FR-30)`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 900 });
    await openFixture(page, 'g-aqa-7517');
    const host = page.locator('#g-aqa-7517 dl-tree');
    await host.scrollIntoViewIfNeeded();
    await expect(host).toHaveAttribute('data-dl-ready', '');
    await host.locator('.dl-has-page .dl-label').click();
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('dialog.dl-card')).toHaveScreenshot(`card-${colorScheme}.png`);
  });
}

test('stacked card with Back (FR-31)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 900 });
  await openFixture(page, 'g-nested-pages');
  const host = page.locator('#g-nested-pages dl-tree');
  await host.scrollIntoViewIfNeeded();
  await expect(host).toHaveAttribute('data-dl-ready', '');
  await openFromTree(host, '4.7 Fundamentals of computer organisation and architecture');
  await page
    .getByRole('dialog')
    .getByRole('link', { name: '4.7.3 The processor and its components' })
    .click();
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('dialog.dl-card')).toHaveScreenshot('card-stacked.png');
});

test('bottom sheet at 320 px (FR-33)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 640 });
  await openFixture(page, 'g-aqa-7517');
  const host = page.locator('#g-aqa-7517 dl-tree');
  await host.scrollIntoViewIfNeeded();
  await expect(host).toHaveAttribute('data-dl-ready', '');
  await host.locator('.dl-has-page .dl-label').click();
  await page.evaluate(() => document.fonts.ready);
  await expect(page).toHaveScreenshot('card-sheet-320.png');
});

test('long card scrolled to the end (FR-34)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 800 });
  await openFixture(page, 'g-long-page');
  const host = page.locator('#g-long-page dl-tree');
  await host.scrollIntoViewIfNeeded();
  await expect(host).toHaveAttribute('data-dl-ready', '');
  await openFromTree(host, 'The memory hierarchy');
  await page.locator('.dl-card-body').evaluate((b) => (b.scrollTop = b.scrollHeight));
  await page.evaluate(() => document.fonts.ready);
  await expect(page).toHaveScreenshot('card-long-scrolled.png');
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`blueprint diagram style, ${colorScheme} (D-120)`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 900 });
    await openFixture(page, 'g-diagram-style');
    await scrollThrough(page);
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('#g-diagram-style .g-output')).toHaveScreenshot(
      `diagram-style-blueprint-${colorScheme}.png`,
    );
  });
}
