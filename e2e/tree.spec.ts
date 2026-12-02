/**
 * Tree rendering (WBS 3.2.1): FR-21 (one control per linked node; click, Enter and Space) and
 * FR-93 for trees (without JavaScript: a fully expanded list with working in-page anchors).
 */
import { expect, test } from './support/harness.js';

const SAMPLE = '#g-aqa-7517';
const PAGE_ID = 'aqa-7517_4-7-fundamentals-of-computer-organisation-and-architecture';

test.describe('with JavaScript', () => {
  test.beforeEach(async ({ page, guard }) => {
    void guard;
    await page.goto('/demo/index.html');
    await page.locator(`${SAMPLE} dl-tree`).scrollIntoViewIfNeeded();
    await expect(page.locator(`${SAMPLE} dl-tree`)).toHaveAttribute('data-dl-ready', '');
  });

  test('has exactly one control among the 15 nodes (FR-21)', async ({ page }) => {
    const tree = page.locator(`${SAMPLE} dl-tree`);
    await expect(tree.locator('.dl-node')).toHaveCount(15);
    await expect(tree.getByRole('button')).toHaveCount(1);
    await expect(tree.getByRole('link')).toHaveCount(0);
    await expect(tree.getByRole('button')).toHaveAccessibleName(
      '4.7 Fundamentals of computer organisation and architecture',
    );
  });

  for (const how of ['click', 'Enter', 'Space'] as const) {
    test(`${how} sends a page request with the page id`, async ({ page }) => {
      const requested = page.evaluate(
        () =>
          new Promise<string>((resolve) =>
            document.addEventListener(
              'dl-page-request',
              (e) => resolve((e as CustomEvent<{ id: string }>).detail.id),
              { once: true },
            ),
          ),
      );
      const button = page.locator(`${SAMPLE} dl-tree`).getByRole('button');
      if (how === 'click') await button.click();
      else {
        await button.focus();
        await page.keyboard.press(how);
      }
      expect(await requested).toBe(PAGE_ID);
    });
  }

  test('jumps to the page section when no card handles the request', async ({ page }) => {
    await page.locator(`${SAMPLE} dl-tree`).getByRole('button').click();
    await expect(page).toHaveURL(new RegExp(`#${PAGE_ID}$`));
  });

  test('stays on the node when a card cancels the request', async ({ page }) => {
    await page.evaluate(() => document.addEventListener('dl-page-request', (e) => e.preventDefault()));
    await page.locator(`${SAMPLE} dl-tree`).getByRole('button').click();
    expect(new URL(page.url()).hash).toBe('');
  });
});

test.describe('without JavaScript (FR-93)', () => {
  test.use({ javaScriptEnabled: false });

  test('shows the whole tree expanded, with the linked node as an anchor to its page', async ({ page }) => {
    await page.goto('/demo/index.html');
    const tree = page.locator(`${SAMPLE} dl-tree`);
    await expect(tree.locator('.dl-node')).toHaveCount(15);
    for (const node of await tree.locator('.dl-node').all()) await expect(node).toBeVisible();
    const link = tree.getByRole('link');
    await expect(link).toHaveCount(1);
    await expect(tree.getByRole('button')).toHaveCount(0);
    await link.click();
    await expect(page).toHaveURL(new RegExp(`#${PAGE_ID}$`));
    await expect(page.locator(`[id="${PAGE_ID}"]`)).toBeInViewport();
  });
});
