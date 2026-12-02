/**
 * FR-24: the tree stays usable at 320 px. Long titles wrap; deep trees scroll inside the tree,
 * never the page.
 */
import { expect, test } from './support/harness.js';

const LONG =
  'A very long topic title that keeps going so that it has to wrap onto a second line on a narrow screen';

test.use({ viewport: { width: 320, height: 700 } });

test('at 320 px: long titles wrap, deep trees scroll inside, the page never scrolls sideways', async ({
  page,
  guard,
}) => {
  void guard;
  await page.goto('/demo/index.html');
  const host = page.locator('#g-deep-tree dl-tree').first();
  await host.scrollIntoViewIfNeeded();
  await expect(host).toHaveAttribute('data-dl-ready', '');
  const tree = host.getByRole('tree');

  // Expand everything, down to the seventh level.
  for (let k = 0; k < 20; k++) {
    const collapsed = tree.locator('[aria-expanded="false"]').first();
    if ((await collapsed.count()) === 0) break;
    await collapsed.locator('.dl-label').click();
  }
  const deepest = tree.getByRole('treeitem', { name: 'Trace tables', exact: true });
  await expect(deepest).toHaveAttribute('aria-level', '7');

  // The page itself has no horizontal scroll.
  const page_ = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(page_.scroll).toBeLessThanOrEqual(page_.client);

  // The tree scrolls inside its own box, and the deepest item is reachable.
  const box = host.locator('.dl-tree');
  const inner = await box.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
  expect(inner.scroll).toBeGreaterThan(inner.client);
  await deepest.focus();
  await expect(deepest).toBeInViewport();

  // A long title wraps onto several lines instead of overflowing.
  const long = tree.getByRole('treeitem', { name: LONG, exact: true });
  const [height, lineHeight] = await long
    .locator('.dl-label')
    .evaluate((el) => [
      el.getBoundingClientRect().height,
      Number.parseFloat(getComputedStyle(el).lineHeight),
    ]);
  expect(height).toBeGreaterThan(1.5 * lineHeight);
});
