// Design review screenshots (WBS 4.4.1, NFR-15): every component built so far, in light and
// dark, at desktop and phone widths, plus print. Chromium only; the output is for people to look
// at, not a regression baseline (those are e2e/__screenshots__/). Needs `pnpm gallery` first.
//   node scripts/design-review.mjs [outDir]    (default docs/design/review/M5)
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2] ?? 'docs/design/review/M5';
mkdirSync(out, { recursive: true });
const PORT = 4179;
const server = spawn(process.execPath, ['e2e/support/server.mjs', String(PORT)], { stdio: 'ignore' });
const BASE = `http://127.0.0.1:${PORT}/demo/index.html`;

const browser = await chromium.launch();
try {
  await new Promise((r) => setTimeout(r, 500));

  /** A page with only one fixture in the gallery, upgraded and with fonts loaded. */
  async function open(
    fixture,
    { width = 1280, height = 900, colorScheme = 'light', javaScript = true, motion = false } = {},
  ) {
    const page = await browser.newPage({
      viewport: { width, height },
      colorScheme,
      reducedMotion: motion ? 'no-preference' : 'reduce',
      javaScriptEnabled: javaScript,
      deviceScaleFactor: 1,
    });
    await page.goto(BASE);
    await page.evaluate((keep) => {
      document.querySelector('.g-header nav')?.remove();
      for (const s of document.querySelectorAll('.g-fixture')) if (s.id !== keep) s.remove();
    }, `g-${fixture}`);
    const output = page.locator(`#g-${fixture} .g-output`);
    for (const host of await output.locator('dl-tree').all()) {
      await host.scrollIntoViewIfNeeded();
      if (javaScript) await page.locator(`#g-${fixture} dl-tree:not([data-dl-ready])`).count();
    }
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(150);
    return { page, output };
  }
  const shot = async (target, name) => {
    await target.screenshot({ path: join(out, `${name}.png`) });
    console.log(name);
  };
  /** Opens a page from a tree chart: `name`'s node, focused first if it has children. */
  const openCard = async (page, fixture, name) => {
    const host = page.locator(`#g-${fixture} dl-tree`).first();
    await host.scrollIntoViewIfNeeded();
    await page.locator(`#g-${fixture} dl-tree[data-dl-ready]`).first().waitFor();
    if (name) {
      const branch = host.locator('.dl-chart-child[data-count]').filter({ hasText: name });
      if (await branch.count()) await branch.first().click();
    }
    const item = name
      ? host.locator('.dl-chart-view .dl-has-page').filter({ hasText: name }).first()
      : host.locator('.dl-chart-view .dl-has-page').first();
    await item.click();
    await page.getByRole('dialog').waitFor();
    await page.waitForTimeout(350);
  };

  for (const scheme of ['light', 'dark']) {
    let { page, output } = await open('aqa-7517', { colorScheme: scheme });
    await shot(output, `tree-${scheme}`);
    await openCard(page, 'aqa-7517');
    await shot(page, `card-${scheme}`);
    await page.close();

    ({ page } = await open('nested-pages', { colorScheme: scheme }));
    await openCard(page, 'nested-pages', '4.7 Fundamentals of computer organisation and architecture');
    await page
      .getByRole('dialog')
      .getByRole('link', { name: '4.7.3 The processor and its components' })
      .click();
    await page.waitForTimeout(350);
    await shot(page, `card-stacked-${scheme}`);
    await page.close();

    ({ page, output } = await open('deep-tree', { colorScheme: scheme }));
    await shot(output, `tree-deep-${scheme}`);
    await page.close();

    ({ page, output } = await open('deep-tree', { width: 320, height: 640, colorScheme: scheme }));
    await shot(output, `tree-deep-320-${scheme}`);
    await page.close();

    ({ page } = await open('aqa-7517', { width: 320, height: 640, colorScheme: scheme }));
    await openCard(page, 'aqa-7517');
    await shot(page, `sheet-320-${scheme}`);
    await page.close();

    ({ page, output } = await open('tables', { colorScheme: scheme }));
    await shot(output, `tables-${scheme}`);
    await page.close();

    ({ page, output } = await open('tables', { width: 320, height: 640, colorScheme: scheme }));
    await shot(output, `tables-320-${scheme}`);
    await page.close();

    // M4: diagrams (bus, flow), and the tree chart.
    for (const fixture of ['bus-layout', 'network', 'pipeline']) {
      ({ page, output } = await open(fixture, { colorScheme: scheme }));
      await shot(output, `${fixture}-${scheme}`);
      await page.close();
    }
    for (const width of [1280, 320]) {
      ({ page } = await open('tree-chart', {
        width,
        height: width === 320 ? 640 : 900,
        colorScheme: scheme,
      }));
      const host = page.locator('#g-tree-chart dl-tree');
      const suffix = width === 320 ? '-320' : '';
      await shot(host, `tree-chart-root${suffix}-${scheme}`);
      await host.getByRole('button', { name: 'Hardware, 3 inside' }).click();
      await host.getByRole('button', { name: 'The processor, 3 inside' }).click();
      await page.mouse.move(0, 0);
      await page.waitForTimeout(150);
      await shot(host, `tree-chart-deep${suffix}-${scheme}`);
      await page.close();
    }
    ({ page, output } = await open('outline', { colorScheme: scheme }));
    await shot(output, `tree-outline-${scheme}`);
    await page.close();

    // M5: animations. Mid-step (paused early in step 1's travel), the controls and tabs at both
    // widths, and the arrival state under reduced motion.
    for (const width of [1280, 320]) {
      const suffix = width === 320 ? '-320' : '';
      ({ page } = await open('animation-state', {
        width,
        height: width === 320 ? 640 : 900,
        colorScheme: scheme,
        motion: true,
      }));
      let figure = page.locator('#g-animation-state figure.dl-figure-drawn');
      await figure.scrollIntoViewIfNeeded();
      await figure.getByRole('button', { name: 'Play' }).click();
      await page.waitForTimeout(200);
      await figure.getByRole('button', { name: 'Pause' }).click();
      await page.mouse.move(0, 0);
      await page.waitForTimeout(150);
      await shot(figure, `animation-mid-step${suffix}-${scheme}`);
      await page.close();

      ({ page } = await open('fetch-decode-execute', {
        width,
        height: width === 320 ? 640 : 900,
        colorScheme: scheme,
      }));
      figure = page.locator('#g-fetch-decode-execute figure.dl-figure-drawn');
      await figure.scrollIntoViewIfNeeded();
      await figure.getByRole('tab', { name: 'Execute LDA 5' }).click();
      await page.mouse.move(0, 0);
      await page.waitForTimeout(150);
      await shot(figure, `animation-tabs${suffix}-${scheme}`);
      await page.close();
    }
    ({ page } = await open('animation-state', { colorScheme: scheme }));
    const still = page.locator('#g-animation-state figure.dl-figure-drawn');
    await still.scrollIntoViewIfNeeded();
    await still.getByRole('button', { name: 'Next step' }).click();
    await page.waitForTimeout(150);
    await shot(still, `animation-reduced-motion-${scheme}`);
    await page.close();

    for (const fixture of ['orphan-page', 'duplicate-pages', 'diagram-edge-cases']) {
      ({ page, output } = await open(fixture, { colorScheme: scheme }));
      for (const s of await output.locator('details:not([open]) > summary').all()) await s.click();
      await shot(output, `${fixture}-${scheme}`);
      await page.close();
    }
  }

  let { page, output } = await open('forced-theme', { colorScheme: 'light' });
  await shot(output, 'forced-dark-on-light');
  await page.close();

  ({ page, output } = await open('forced-light', { colorScheme: 'dark' }));
  await shot(output, 'forced-light-on-dark');
  await page.close();

  ({ page } = await open('tree-chart', { colorScheme: 'light' }));
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  await page.locator('#g-tree-chart dl-tree').getByRole('button', { name: 'Hardware, 3 inside' }).focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  await shot(page.locator('#g-tree-chart dl-tree'), 'tree-chart-forced-colours');
  await page.close();

  ({ page, output } = await open('aqa-7517', { colorScheme: 'light', javaScript: false }));
  await shot(output, 'no-js');
  await page.close();

  // M5: an animation in forced colours, mid-step; and without JavaScript and in print.
  ({ page } = await open('animation-state', { colorScheme: 'light', motion: true }));
  await page.emulateMedia({ forcedColors: 'active' });
  const forced = page.locator('#g-animation-state figure.dl-figure-drawn');
  await forced.scrollIntoViewIfNeeded();
  await forced.getByRole('button', { name: 'Play' }).click();
  await page.waitForTimeout(200);
  await forced.getByRole('button', { name: 'Pause' }).click();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(150);
  await shot(forced, 'animation-forced-colours');
  await page.close();

  ({ page, output } = await open('animation-state', { colorScheme: 'light', javaScript: false }));
  await shot(output, 'animation-no-js');
  await page.close();

  ({ page, output } = await open('animation-state', { colorScheme: 'light' }));
  await page.locator('#g-animation-state dl-diagram').scrollIntoViewIfNeeded();
  await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
  await page.emulateMedia({ media: 'print' });
  await page.waitForTimeout(150);
  await shot(output, 'animation-print');
  await page.close();

  ({ page, output } = await open('aqa-7517', { colorScheme: 'dark' }));
  await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
  await page.emulateMedia({ media: 'print' });
  await page.waitForTimeout(150);
  await shot(output, 'print-from-dark');
  await page.close();
} finally {
  await browser.close();
  server.kill();
}
