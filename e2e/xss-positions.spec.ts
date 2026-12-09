/**
 * XSS corpus across every syntax position, in the browser (WBS 8.2.1, NFR-06). Every payload of
 * `packages/core/test/robustness/xss-corpus.ts`, in every position, built by the real CLI in
 * both output modes, then used: every component started, the card opened, its animation played
 * and stepped, and focus moved through the page.
 *
 * - **Without the CSP** (stripped from the response), so markup that got through would run:
 *   no payload runs (`__x` is never called), and the DOM, runtime-built parts included, holds no
 *   script, event handler, author `style` or script-capable URL.
 * - **Under the CSP** as built (single file) or sent as a header (site): no violation, no console
 *   error (the harness guard).
 *
 * Needs `pnpm build` first (it runs packages/cli/bin/dialect.js).
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { corpusDocument, PAYLOADS } from '../packages/core/test/robustness/xss-corpus.js';
import { expect, scrollThrough, test } from './support/harness.js';

const CLI = 'packages/cli/bin/dialect.js';
let OUT = '';
const name = (i: number): string => `p${String(i + 1).padStart(2, '0')}`;

// One build per worker: the payload tests run in parallel, and every worker runs beforeAll.
test.beforeAll(({ browserName }, info) => {
  OUT = `e2e/.out/xss-${browserName}-${info.workerIndex}`;
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(`${OUT}/src`, { recursive: true });
  PAYLOADS.forEach((p, i) => writeFileSync(`${OUT}/src/${name(i)}.md`, corpusDocument(p)));
  const run = (args: string[]) => execFileSync(process.execPath, [CLI, 'build', ...args], { stdio: 'pipe' });
  run([`${OUT}/src`, '--site', '-o', `${OUT}/site`]);
  PAYLOADS.forEach((_, i) => run([`${OUT}/src/${name(i)}.md`, '-o', `${OUT}/single/${name(i)}.html`]));
});

/** Records any payload that runs. */
const TRAP = `window.__hits = []; window.__x = (n) => window.__hits.push(n);`;

/** Starts everything, opens the card, plays and steps its animation, and tabs through the page. */
async function useEverything(page: Page): Promise<void> {
  await scrollThrough(page);
  await expect(page.locator('dl-tree[data-dl-ready]')).toHaveCount(2);
  const id = await page.locator('dl-page').first().getAttribute('id');
  await page.evaluate((h) => (location.hash = h), `page=${id}`);
  const card = page.locator('dialog.dl-card[open]');
  await expect(card).toBeVisible();
  await expect(card.locator('dl-animation')).toHaveAttribute('data-dl-ready', '');
  await card.getByRole('button', { name: 'Play' }).first().click();
  for (let k = 0; k < 6; k++) await card.getByRole('button', { name: 'Next' }).first().click();
  for (let k = 0; k < 25; k++) await page.keyboard.press('Tab');
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
  for (let k = 0; k < 25; k++) await page.keyboard.press('Tab');
  await page.mouse.move(400, 300);
  await page.mouse.move(600, 500);
}

/** Everything in the live DOM that could run script or restyle the page. */
function dangers(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found: string[] = [];
    const runtime = (s: HTMLScriptElement) =>
      /\/_dialect\/dialect\.js$/.test(s.src) || s.textContent?.startsWith('/* Dialect');
    const roots: (Document | DocumentFragment)[] = [
      document,
      ...[...document.querySelectorAll('template')].map((t) => t.content),
    ];
    for (const root of roots)
      for (const el of root.querySelectorAll('*')) {
        const tag = el.localName;
        if (tag === 'script' && !runtime(el as HTMLScriptElement)) found.push('<script>');
        if (['iframe', 'object', 'embed', 'base', 'form'].includes(tag)) found.push(`<${tag}>`);
        for (const { name, value } of el.attributes) {
          if (name.startsWith('on')) found.push(`<${tag} ${name}>`);
          // The runtime sets some positions through the CSSOM, which shows as a style attribute;
          // author text must never reach one.
          if (name === 'style' && /XSS|position|background/.test(value))
            found.push(`<${tag} style=${value}>`);
          if (/^(href|src|xlink:href|action|formaction|srcset|data)$/.test(name)) {
            // eslint-disable-next-line no-control-regex -- control characters are what a browser strips
            const url = value.replace(/[\u0000-\u0020\u007f]/g, '').toLowerCase();
            if (/^(javascript|vbscript|data|file):/.test(url))
              found.push(`<${tag} ${name}=${url.slice(0, 40)}>`);
          }
        }
      }
    return found;
  });
}

const stripCsp = (html: string) => html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/i, '');

for (const [i] of PAYLOADS.entries()) {
  test(`payload ${i + 1}: nothing runs, in either output mode, with or without the CSP`, async ({ page }) => {
    await page.addInitScript(TRAP);
    for (const url of [`/${OUT}/site/${name(i)}.html`, `/${OUT}/single/${name(i)}.html`]) {
      // Without the CSP: what got through would run.
      await page.route(`**${url}`, async (route) => {
        const response = await route.fetch();
        await route.fulfill({ response, body: stripCsp(await response.text()) });
      });
      await page.goto(url);
      await useEverything(page);
      expect(await page.evaluate(() => (window as unknown as { __hits: number[] }).__hits), url).toEqual([]);
      expect(await dangers(page), url).toEqual([]);
      await page.unroute(`**${url}`);
    }
    // Under the CSP, as each mode ships: the guard fails the test on any violation or error.
    for (const url of [`/${OUT}/site/${name(i)}.html?csp=strict`, `/${OUT}/single/${name(i)}.html`]) {
      await page.goto(url);
      await useEverything(page);
      expect(await page.evaluate(() => (window as unknown as { __hits: number[] }).__hits), url).toEqual([]);
    }
  });
}

test('control: the trap and the DOM check catch a payload that does get in', async ({ page }) => {
  await page.addInitScript(TRAP);
  const url = `/${OUT}/site/${name(0)}.html`;
  await page.route(`**${url}`, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: stripCsp(await response.text()) });
  });
  await page.goto(url);
  await page.evaluate(() => {
    const img = document.createElement('img');
    img.setAttribute('onerror', '__x(0)');
    img.src = 'x';
    document.body.append(img);
  });
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __hits: number[] }).__hits))
    .toEqual([0]);
  expect(await dangers(page)).toEqual(['<img onerror>']);
});
