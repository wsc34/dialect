/**
 * `dialect build file.md` (WBS 7.2.1, FR-84, FR-87, NFR-01, D-041): the real CLI's single-file
 * output opens from `file://` with every network request blocked, and works fully: tree, card,
 * table, diagram, animation and fonts, with no CSP violation and no console error.
 *
 * Needs `pnpm build` first (it runs packages/cli/bin/dialect.js).
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test as base, expect, type Page } from '@playwright/test';
import { axeViolations } from './support/harness.js';
import { openFromTree } from './support/tree.js';

const CARD = '4.7 Fundamentals of computer organisation and architecture';

interface Watch {
  readonly blocked: string[];
  readonly csp: string[];
  readonly errors: string[];
}

const test = base.extend<{ watch: Watch }>({
  watch: async ({ page }, use) => {
    const watch: Watch = { blocked: [], csp: [], errors: [] };
    // Offline: anything that is not the file itself or a data: URL is refused (NFR-01).
    await page.route('**/*', (route) => {
      const url = route.request().url();
      if (url.startsWith('file:') || url.startsWith('data:')) return route.continue();
      watch.blocked.push(url);
      return route.abort('internetdisconnected');
    });
    await page.exposeFunction('__dlCsp', (t: string) => watch.csp.push(t));
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (e) =>
        (window as unknown as { __dlCsp(t: string): void }).__dlCsp(
          `${e.violatedDirective}: ${e.blockedURI}`,
        ),
      );
    });
    page.on('console', (m) => {
      if (m.type() === 'error') watch.errors.push(m.text());
    });
    page.on('pageerror', (e) => watch.errors.push(String(e)));
    await use(watch);
    expect(watch.blocked, 'network requests (NFR-01)').toEqual([]);
    expect(watch.csp, 'CSP violations').toEqual([]);
    expect(watch.errors, 'console errors').toEqual([]);
  },
});

const out = mkdtempSync(join(tmpdir(), 'dialect-e2e-'));
const build = (name: string, ...flags: string[]): string => {
  const file = join(out, name);
  execFileSync(
    process.execPath,
    ['packages/cli/bin/dialect.js', 'build', 'demo/fixtures/aqa-7517.md', '-o', file, ...flags],
    {
      stdio: 'pipe',
    },
  );
  return file;
};
const fonts = build('aqa.html');
const system = build('aqa-system.html', '--system-fonts');

async function open(page: Page, file: string): Promise<void> {
  await page.goto(pathToFileURL(file).href);
  await expect(page.locator('dl-tree')).toHaveAttribute('data-dl-ready', '');
}

test('the reference sample works from file:// with the network blocked (FR-84)', async ({ page, watch }) => {
  void watch;
  await open(page, fonts);
  await expect(page).toHaveTitle('AQA 7517 reference sample');

  await openFromTree(page.locator('dl-tree'), CARD);
  const card = page.getByRole('dialog', { name: CARD });
  await expect(card).toBeVisible();
  await expect(card.getByRole('table')).toBeVisible();
  const animation = card.locator('dl-animation');
  await expect(animation).toHaveAttribute('data-dl-ready', '');
  await expect(card.locator('dl-diagram svg').first()).toBeVisible();

  const group = card.locator('[role="group"]').filter({ has: page.getByRole('button', { name: 'Play' }) });
  await group.getByRole('button', { name: 'Play' }).click();
  await expect(group.locator('.dl-step-count')).toHaveText(/Step [2-4] of 4/, { timeout: 15000 });

  expect(await axeViolations(page), 'axe-core WCAG 2.2 AA violations').toEqual([]);
});

test('the inlined fonts load; --system-fonts loads none and is smaller (FR-87)', async ({ page, watch }) => {
  void watch;
  await open(page, fonts);
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/["']/g, ''));
  });
  expect(loaded).toEqual(expect.arrayContaining(['Dialect Serif', 'Dialect Sans']));
  expect(loaded.every((f) => f.startsWith('Dialect '))).toBe(true);

  await open(page, system);
  expect(await page.evaluate(() => document.fonts.size)).toBe(0);
  expect(statSync(system).size).toBeLessThan(statSync(fonts).size - 50_000);
});
