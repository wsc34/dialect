/**
 * Browser test harness (WBS 3.1.3): Chromium, Firefox and WebKit, against a local static server.
 *
 * - `pnpm e2e` runs every spec in e2e/ (build first: `pnpm build`).
 * - Visual specs (e2e/visual/) compare against Linux baselines made in CI
 *   (`.github/workflows/visual-baselines.yml`); they are skipped on other platforms, because
 *   font rendering differs between operating systems.
 */
import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? [['list'], ['html', { open: 'never' }]] : 'list',
  snapshotPathTemplate: '{testDir}/__screenshots__/{projectName}/{arg}{ext}',
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.002, animations: 'disabled' } },
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
  },
  // The NFR-04 measurements (e2e/perf/, WBS 8.1.1) run alone, in their own project, only with
  // `pnpm perf` (which sets DL_PERF): parallel workers would distort them.
  projects: process.env['DL_PERF']
    ? [{ name: 'perf', testMatch: /perf\/.*\.spec\.ts$/, use: { ...devices['Desktop Chrome'] } }]
    : [
        { name: 'chromium', testIgnore: /perf\//, use: { ...devices['Desktop Chrome'] } },
        { name: 'firefox', testIgnore: /perf\//, use: { ...devices['Desktop Firefox'] } },
        { name: 'webkit', testIgnore: /perf\//, use: { ...devices['Desktop Safari'] } },
      ],
  webServer: {
    command: `node e2e/support/server.mjs ${PORT}`,
    url: `http://127.0.0.1:${PORT}/demo/index.html`,
    reuseExistingServer: !process.env['CI'],
  },
});
