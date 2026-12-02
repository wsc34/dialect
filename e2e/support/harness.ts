/**
 * Shared helpers for the browser tests (WBS 3.1.3).
 *
 * `test` is Playwright's test with a `guard` fixture: every page in a test is watched for CSP
 * violations, requests to any other origin (blocked and recorded, NFR-01) and console errors.
 * At the end of the test, anything recorded fails it, unless the test says it expected it.
 */
import AxeBuilder from '@axe-core/playwright';
import { test as base, expect, type Page } from '@playwright/test';

export interface Guard {
  readonly cspViolations: string[];
  readonly offOriginRequests: string[];
  readonly consoleErrors: string[];
  /** Call when the test deliberately causes problems, so they do not fail it. */
  expectProblems(): void;
}

export const test = base.extend<{ guard: Guard }>({
  guard: async ({ page, baseURL }, use) => {
    const origin = new URL(baseURL ?? 'http://127.0.0.1').origin;
    let expected = false;
    const guard: Guard = {
      cspViolations: [],
      offOriginRequests: [],
      consoleErrors: [],
      expectProblems: () => {
        expected = true;
      },
    };
    await page.route('**/*', (route) => {
      const url = route.request().url();
      if (url.startsWith('data:') || new URL(url).origin === origin) return route.continue();
      guard.offOriginRequests.push(url);
      return route.abort('blockedbyclient');
    });
    await page.exposeFunction('__dlCspViolation', (text: string) => guard.cspViolations.push(text));
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (e) => {
        (window as unknown as { __dlCspViolation(t: string): void }).__dlCspViolation(
          `${e.violatedDirective}: ${e.blockedURI || 'inline'}`,
        );
      });
    });
    page.on('console', (m) => {
      if (m.type() === 'error') guard.consoleErrors.push(m.text());
    });
    page.on('pageerror', (e) => guard.consoleErrors.push(String(e)));
    await use(guard);
    if (!expected) {
      expect(guard.cspViolations, 'CSP violations').toEqual([]);
      expect(guard.offOriginRequests, 'requests to other origins (NFR-01)').toEqual([]);
      expect(guard.consoleErrors, 'console errors').toEqual([]);
    }
  },
});

export { expect };

/** WCAG 2.2 A and AA rules (NFR-05). Best-practice rules are reported by the gallery audit only. */
export const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** Runs axe-core on the page (or part of it) and returns a readable list of violations. */
export async function axeViolations(page: Page, include?: string): Promise<string[]> {
  let builder = new AxeBuilder({ page }).withTags(WCAG_TAGS);
  if (include) builder = builder.include(include);
  const { violations } = await builder.analyze();
  return violations.flatMap((v) => v.nodes.map((n) => `${v.id} (${v.impact}): ${n.target.join(' ')}`));
}

/** Fails the test if axe finds any WCAG violation. */
export async function expectAccessible(page: Page, include?: string): Promise<void> {
  // Check the settled page: mid-transition, a fading card fails colour contrast.
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))),
  );
  expect(await axeViolations(page, include), 'axe-core WCAG 2.2 AA violations').toEqual([]);
}

/** Scrolls through the whole page so every lazily upgraded component starts. */
export async function scrollThrough(page: Page): Promise<void> {
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += window.innerHeight / 2) {
      window.scrollTo(0, y);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }
  });
}
