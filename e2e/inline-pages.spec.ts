/**
 * Inline fallback sections (WBS 3.3.6): a duplicate page renders inline as a plain section
 * (FR-12); an orphan page renders inline, collapsed, where it was written (FR-13).
 */
import { expect, test } from './support/harness.js';
import { openFromTree } from './support/tree.js';

const DUP = '#g-duplicate-pages .g-output';
const ORPHAN = '#g-orphan-page .g-output';
const ORPHAN_TITLE = '4.6 Fundementals of computer systems';

for (const javaScriptEnabled of [true, false]) {
  test.describe(javaScriptEnabled ? 'with JavaScript' : 'without JavaScript', () => {
    test.use({ javaScriptEnabled });

    test.beforeEach(async ({ page, guard }) => {
      void guard;
      await page.goto('/demo/index.html');
    });

    test('the second page with a title is shown inline, so nothing is lost (FR-12)', async ({ page }) => {
      const second = page.locator(`${DUP} section.dl-duplicate`);
      await expect(second).toHaveCount(1);
      await expect(second.getByRole('heading', { name: '4.5.1 Number systems' })).toBeVisible();
      await expect(second.getByText('This second page has the same title.')).toBeVisible();
    });

    test('a page no node opens is a collapsed section that opens by keyboard (FR-13)', async ({ page }) => {
      const details = page.locator(`${ORPHAN} details.dl-orphan`);
      const body = details.getByText('Hardware and software, classification of software');
      await expect(details).not.toHaveAttribute('open');
      await expect(body).toBeHidden();
      await details.locator('summary').focus();
      await page.keyboard.press('Enter');
      await expect(body).toBeVisible();
      await page.keyboard.press('Space');
      await expect(body).toBeHidden();
      await expect(details.locator('summary')).toHaveText(ORPHAN_TITLE);
    });
  });
}

test('with JavaScript, the first page opens as a card and the duplicate stays inline (FR-12)', async ({
  page,
  guard,
}) => {
  void guard;
  await page.goto('/demo/index.html');
  const tree = page.locator('#g-duplicate-pages dl-tree');
  await tree.scrollIntoViewIfNeeded();
  await expect(tree).toHaveAttribute('data-dl-ready', '');
  await openFromTree(tree, '4.5.1 Number systems');
  const card = page.getByRole('dialog', { name: '4.5.1 Number systems' });
  await expect(card.getByText('Natural numbers, integers')).toBeVisible();
  await expect(card.getByText('This second page')).toHaveCount(0);
});

test('printing opens collapsed orphan sections, then closes them again', async ({ page, guard }) => {
  void guard;
  await page.goto('/demo/index.html');
  const details = page.locator(`${ORPHAN} details.dl-orphan`);
  await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
  await expect(details).toHaveAttribute('open');
  await page.evaluate(() => dispatchEvent(new Event('afterprint')));
  await expect(details).not.toHaveAttribute('open');
});
