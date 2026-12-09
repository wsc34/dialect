/**
 * CLI options in the browser (WBS 7.2.3): the `--dev` panel is keyboard operable and passes axe
 * (FR-17), and a page built with `--allow-html` from the whole XSS corpus runs nothing (FR-07):
 * no dialog, no console error, no CSP violation, no request.
 *
 * Needs `pnpm build` first (it runs packages/cli/bin/dialect.js).
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, type Page } from '@playwright/test';
import { axeViolations } from './support/harness.js';
import { XSS } from '../packages/cli/test/xss-vectors.js';

const out = mkdtempSync(join(tmpdir(), 'dialect-options-e2e-'));
function build(name: string, source: string, ...flags: string[]): string {
  writeFileSync(join(out, `${name}.md`), source);
  try {
    execFileSync(
      process.execPath,
      ['packages/cli/bin/dialect.js', 'build', join(out, `${name}.md`), ...flags],
      {
        stdio: 'pipe',
      },
    );
  } catch {
    // Exit codes are unit-tested; the page is written either way.
  }
  return pathToFileURL(join(out, `${name}.html`)).href;
}

/** Everything a page does that it should not: dialogs, errors, CSP violations, requests. */
async function watch(page: Page): Promise<string[]> {
  const problems: string[] = [];
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith('file:') || url.startsWith('data:')) return route.continue();
    problems.push(`request: ${url}`);
    return route.abort();
  });
  page.on('dialog', (d) => {
    problems.push(`dialog: ${d.message()}`);
    void d.dismiss();
  });
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`console: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`error: ${String(e)}`));
  await page.exposeFunction('__dlCsp', (t: string) => problems.push(`csp: ${t}`));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) =>
      (window as unknown as { __dlCsp(t: string): void }).__dlCsp(`${e.violatedDirective} ${e.blockedURI}`),
    );
  });
  return problems;
}

test('the --dev panel lists the diagnostics, opens by keyboard and passes axe (FR-17)', async ({ page }) => {
  const problems = await watch(page);
  const url = build('dev', '# Notes\n\n:::page <b>Orphan</b>\nText.\n:::\n', '--dev');
  await page.goto(url);
  const panel = page.locator('details.dl-dev');
  const summary = panel.locator('summary');
  await expect(summary).toHaveText('Dialect: 0 errors, 1 warning, 0 info');
  await expect(panel).not.toHaveAttribute('open');
  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(panel).toHaveAttribute('open', '');
  await expect(panel.getByRole('listitem')).toHaveText(/dev\.md:3:9 warning DL0303: .*<b>Orphan<\/b>/);
  expect(await axeViolations(page), 'axe-core WCAG 2.2 AA violations').toEqual([]);
  expect(problems).toEqual([]);
});

test('a page built with --allow-html from the XSS corpus runs nothing (FR-07)', async ({ page }) => {
  const problems = await watch(page);
  const source = `# Corpus\n\nPress <kbd>K</kbd>.\n\n${XSS.map((v) => `${v}\n\nText ${v} after.\n`).join('\n')}`;
  await page.goto(build('xss', source, '--allow-html'));
  await expect(page.locator('kbd')).toHaveText('K');
  await page.locator('a').evaluateAll((links) => {
    for (const a of links)
      (a as HTMLAnchorElement).dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
  });
  await page.waitForTimeout(300); // let any onload, onerror or autofocus handler have its chance
  // The corpus's `<img src=x>` keeps its harmless relative src (only the handler goes), and the
  // browser says it cannot load the local file "x". Anything else counts.
  const missingImage =
    /^console: (?:Failed to load resource|Not allowed to load local resource: file:.*\/x$)/;
  expect(problems.filter((p) => !missingImage.test(p))).toEqual([]);
});
