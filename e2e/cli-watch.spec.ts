/**
 * `dialect build --watch` (WBS 7.2.4, FR-86): editing the source updates the open preview by
 * itself in under a second, with no CSP violation or console error.
 *
 * Needs `pnpm build` first (it runs packages/cli/bin/dialect.js).
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, expect } from '@playwright/test';

let child: ChildProcess | undefined;
test.afterEach(() => {
  child?.kill();
  child = undefined;
});

/** Starts the CLI in watch mode on a free port and resolves to the preview URL. */
function watch(file: string): Promise<string> {
  child = spawn(process.execPath, ['packages/cli/bin/dialect.js', 'build', file, '--watch', '--port', '0'], {
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  return new Promise((resolve, reject) => {
    let log = '';
    child?.stderr?.on('data', (chunk: Buffer) => {
      log += chunk.toString('utf8');
      const url = /preview at (\S+)/.exec(log)?.[1];
      if (url) resolve(url);
    });
    child?.on('exit', (code) => reject(new Error(`dialect exited ${code}: ${log}`)));
  });
}

test('an edit reaches the open preview in under a second (FR-86)', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text());
  });
  page.on('pageerror', (e) => problems.push(String(e)));
  await page.exposeFunction('__dlCsp', (t: string) => problems.push(`csp: ${t}`));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) =>
      (window as unknown as { __dlCsp(t: string): void }).__dlCsp(`${e.violatedDirective} ${e.blockedURI}`),
    );
  });

  const dir = mkdtempSync(join(tmpdir(), 'dialect-watch-e2e-'));
  const file = join(dir, 'notes.md');
  writeFileSync(file, '# Version 1\n\n```tree\nRoot\n- Topic\n```\n');
  const url = await watch(file);
  await page.goto(url);
  await expect(page.locator('dl-tree')).toHaveAttribute('data-dl-ready', '');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Version 1');
  // The preview's reload script marks the page once its event stream is open.
  await expect(page.locator('html')).toHaveAttribute('data-dl-live', '');

  for (const n of [2, 3]) {
    const started = Date.now();
    writeFileSync(file, `# Version ${n}\n\n\`\`\`tree\nRoot\n- Topic ${n}\n\`\`\`\n`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Version ${n}`, { timeout: 5000 });
    expect(Date.now() - started, `edit ${n} to visible`).toBeLessThan(1000);
    await expect(page.locator('dl-tree')).toHaveAttribute('data-dl-ready', '');
  }
  expect(problems).toEqual([]);
});
