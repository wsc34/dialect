/**
 * Token override (WBS 4.1.2, FR-90): a reader's stylesheet that sets a documented token changes
 * the output, with no other change. Served from this origin, as the strict CSP requires.
 */
import { expect, test } from './support/harness.js';

test('overriding --dl-accent recolours the clickable tree item', async ({ page, guard }) => {
  void guard;
  await page.emulateMedia({ colorScheme: 'light' });
  await page.route('**/__override.css', (route) =>
    route.fulfill({ contentType: 'text/css', body: ':root { --dl-accent: rgb(11, 110, 79); }' }),
  );
  await page.goto('/demo/index.html');
  const host = page.locator('#g-aqa-7517 dl-tree');
  await host.scrollIntoViewIfNeeded(); // trees start as they come into view
  await expect(host).toHaveAttribute('data-dl-ready', '');
  const item = host.locator('.dl-chart-view .dl-has-page');
  await expect(item).toHaveCSS('color', 'rgb(28, 90, 166)'); // the default accent
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = '/__override.css';
        link.onload = () => resolve();
        document.head.append(link);
      }),
  );
  await expect(item).toHaveCSS('color', 'rgb(11, 110, 79)');
});
