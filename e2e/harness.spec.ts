/**
 * WBS 3.1.3 acceptance: the harness fails when it should (NFR-01, NFR-05, NFR-07).
 */
import { axeViolations, expect, test } from './support/harness.js';

test('a deliberate accessibility violation is found', async ({ page }) => {
  await page.goto('/e2e/fixtures/axe-violation.html');
  const violations = await axeViolations(page);
  expect(violations.some((v) => v.startsWith('image-alt'))).toBe(true);
  expect(violations.some((v) => v.startsWith('label'))).toBe(true);
});

test('a deliberate CSP violation is recorded', async ({ page, guard }) => {
  guard.expectProblems();
  await page.goto('/e2e/fixtures/csp-violation.html');
  await expect.poll(() => guard.cspViolations.length).toBeGreaterThan(0);
  expect(guard.cspViolations.join()).toContain('style-src');
});

test('a request to another origin is blocked and recorded', async ({ page, guard }) => {
  guard.expectProblems();
  await page.goto('/e2e/fixtures/offline-violation.html');
  await expect.poll(() => guard.offOriginRequests).toEqual(['https://example.invalid/tracker.png']);
});
