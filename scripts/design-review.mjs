// Design review screenshots (WBS 4.4.1, NFR-15): every component built so far, in light and
// dark, at desktop and phone widths, plus print. Chromium only; the output is for people to look
// at, not a regression baseline (those are e2e/__screenshots__/). Needs `pnpm gallery` first.
//   node scripts/design-review.mjs [outDir]    (default docs/design/review/M3)
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2] ?? 'docs/design/review/M3';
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
    { width = 1280, height = 900, colorScheme = 'light', javaScript = true } = {},
  ) {
    const page = await browser.newPage({
      viewport: { width, height },
      colorScheme,
      reducedMotion: 'reduce',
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
  const openCard = async (page, fixture, name) => {
    const host = page.locator(`#g-${fixture} dl-tree`).first();
    await host.scrollIntoViewIfNeeded();
    await host.locator('[data-dl-ready]').count();
    const item = name
      ? host.getByRole('treeitem', { name, exact: true }).locator('.dl-label')
      : host.locator('.dl-has-page .dl-label').first();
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

  ({ page, output } = await open('aqa-7517', { colorScheme: 'light', javaScript: false }));
  await shot(output, 'no-js');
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
