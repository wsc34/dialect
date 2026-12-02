/**
 * The tree (WBS 3.2.1–3.2.3): FR-21 linked nodes, FR-22 collapse, FR-23 the WAI-ARIA tree
 * pattern, and FR-93 for trees (without JavaScript: fully expanded, anchors to the pages).
 */
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './support/harness.js';

const SAMPLE = '#g-aqa-7517';
const SAMPLE_PAGE = 'aqa-7517_4-7-fundamentals-of-computer-organisation-and-architecture';
const DEEP = '#g-deep-tree';
const DEEP_PAGE = 'deep-tree_finite-state-machines';

/** The nth tree in a gallery section, after it has upgraded. */
async function tree(page: Page, section: string, nth = 0): Promise<Locator> {
  const host = page.locator(`${section} dl-tree`).nth(nth);
  await host.scrollIntoViewIfNeeded();
  await expect(host).toHaveAttribute('data-dl-ready', '');
  return host.getByRole('tree');
}

const item = (t: Locator, name: string) => t.getByRole('treeitem', { name, exact: true });

/** Resolves with the id of the next page request. */
function nextPageRequest(page: Page): Promise<string> {
  return page.evaluate(
    () =>
      new Promise<string>((resolve) =>
        document.addEventListener(
          'dl-page-request',
          (e) => resolve((e as CustomEvent<{ id: string }>).detail.id),
          {
            once: true,
          },
        ),
      ),
  );
}

test.describe('with JavaScript', () => {
  test.beforeEach(async ({ page, guard }) => {
    void guard;
    await page.goto('/demo/index.html');
  });

  test('is a tree of 15 items with one that opens a page (FR-21)', async ({ page }) => {
    const t = await tree(page, SAMPLE);
    await expect(t).toHaveAccessibleName('AQA 7517');
    await expect(t.getByRole('treeitem')).toHaveCount(15);
    await expect(t.locator('.dl-has-page')).toHaveCount(1);
    await expect(t.locator('.dl-has-page')).toHaveAccessibleName(
      '4.7 Fundamentals of computer organisation and architecture',
    );
    await expect(t.getByRole('link')).toHaveCount(0);
    await expect(t.getByRole('button')).toHaveCount(0);
    // Items are named by their own label, not their children's text (WCAG 2.5.3).
    await expect(item(t, 'AQA 7517')).toHaveCount(1);
    await expect(item(t, '4.6 Fundamentals of computer systems')).toHaveAttribute('aria-level', '2');
    await expect(item(t, '4.6 Fundamentals of computer systems')).toHaveAttribute('aria-posinset', '6');
    await expect(item(t, '4.6 Fundamentals of computer systems')).toHaveAttribute('aria-setsize', '14');
  });

  test('has a single tab stop (FR-23)', async ({ page }) => {
    const t = await tree(page, SAMPLE);
    await expect(t.locator('[tabindex="0"]')).toHaveCount(1);
    await expect(t.locator('a[href], button, [tabindex="0"]')).toHaveCount(1);
  });

  for (const how of ['click', 'Enter', 'Space'] as const) {
    test(`${how} on the linked item sends a page request`, async ({ page }) => {
      const t = await tree(page, SAMPLE);
      const requested = nextPageRequest(page);
      const linked = t.locator('.dl-has-page');
      if (how === 'click') await linked.locator('.dl-label').click();
      else {
        await linked.focus();
        await page.keyboard.press(how);
      }
      expect(await requested).toBe(SAMPLE_PAGE);
    });
  }

  test('shows the page section when no card handles the request', async ({ page }) => {
    const t = await tree(page, SAMPLE);
    await t.locator('.dl-has-page .dl-label').click();
    await expect(page).toHaveURL(new RegExp(`#${SAMPLE_PAGE}$`));
  });

  test('stays put when a card cancels the request', async ({ page }) => {
    const t = await tree(page, SAMPLE);
    await page.evaluate(() => document.addEventListener('dl-page-request', (e) => e.preventDefault()));
    await t.locator('.dl-has-page .dl-label').click();
    expect(new URL(page.url()).hash).toBe('');
    await expect(t.locator('.dl-has-page')).toBeFocused();
  });

  test('starts expanded to depth 2 by default (FR-22)', async ({ page }) => {
    const t = await tree(page, DEEP, 0);
    await expect(item(t, 'Computer science')).toHaveAttribute('aria-expanded', 'true');
    await expect(item(t, 'Theory of computation')).toHaveAttribute('aria-expanded', 'true');
    await expect(item(t, 'Abstraction and automation')).toHaveAttribute('aria-expanded', 'false');
    await expect(item(t, 'Abstraction and automation')).toBeVisible();
    await expect(t.getByText('Problem solving', { exact: true })).toBeHidden();
  });

  test('open=1 starts with only the root expanded (FR-22)', async ({ page }) => {
    const t = await tree(page, DEEP, 1);
    await expect(item(t, 'Networks')).toHaveAttribute('aria-expanded', 'true');
    await expect(item(t, 'Communication')).toHaveAttribute('aria-expanded', 'false');
    await expect(t.getByText('Serial and parallel', { exact: true })).toBeHidden();
  });

  test('open=all starts fully expanded (FR-22)', async ({ page }) => {
    const t = await tree(page, DEEP, 2);
    await expect(t.getByText('Third normal form', { exact: true })).toBeVisible();
    await expect(t.locator('[aria-expanded="false"]')).toHaveCount(0);
  });

  test('clicking a row expands and collapses it', async ({ page }) => {
    const t = await tree(page, DEEP, 1);
    const communication = item(t, 'Communication');
    await communication.locator('.dl-label').click();
    await expect(communication).toHaveAttribute('aria-expanded', 'true');
    await expect(t.getByText('Serial and parallel', { exact: true })).toBeVisible();
    await communication.locator('.dl-disclosure').click();
    await expect(communication).toHaveAttribute('aria-expanded', 'false');
    await expect(communication).toBeFocused();
  });

  test('the keyboard reaches every item and opens a page (FR-23)', async ({ page }) => {
    const t = await tree(page, DEEP, 0);
    const total = await t.locator('[role="treeitem"]').count(); // hidden ones too
    await item(t, 'Computer science').focus();
    const focusedName = () => page.evaluate(() => (document.activeElement?.textContent ?? '').trim());
    const visited = new Set<string>([await focusedName()]);
    for (let k = 0; k < 4 * total; k++) {
      const expanded = await page.evaluate(() => document.activeElement?.getAttribute('aria-expanded'));
      const before = await focusedName();
      await page.keyboard.press(expanded === 'false' ? 'ArrowRight' : 'ArrowDown');
      const after = await focusedName();
      visited.add(after);
      if (expanded !== 'false' && after === before) break; // the last item
    }
    expect(total).toBe(14);
    expect(visited.size).toBe(total);

    await page.keyboard.press('Home');
    await expect(item(t, 'Computer science')).toBeFocused();
    await page.keyboard.press('End');
    await expect(
      item(
        t,
        'A very long topic title that keeps going so that it has to wrap onto a second line on a narrow screen',
      ),
    ).toBeFocused();
    await page.keyboard.press('ArrowLeft'); // a leaf: moves to its parent
    await expect(item(t, 'Computer science')).toBeFocused();
    await page.keyboard.press('ArrowLeft'); // expanded: collapses
    await expect(item(t, 'Computer science')).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('f'); // typeahead: the next visible item starting with "f"
    await expect(item(t, 'Following and writing algorithms')).toBeFocused();
    await page.keyboard.press('f'); // the same letter again cycles to the next match
    await expect(item(t, 'Finite state machines')).toBeFocused();
    await page.keyboard.press('Home');
    await page.keyboard.type('fu'); // several letters match a prefix
    await expect(item(t, 'Fundamentals of programming')).toBeFocused();
    await page.keyboard.press('Home');
    await page.waitForTimeout(600); // let the typeahead buffer expire
    await page.keyboard.type('fi');
    await expect(item(t, 'Finite state machines')).toBeFocused();
    const requested = nextPageRequest(page);
    await page.keyboard.press('Enter');
    expect(await requested).toBe(DEEP_PAGE);
  });

  test('collapsing a group moves focus out of it', async ({ page }) => {
    const t = await tree(page, DEEP, 2);
    await item(t, 'Third normal form').focus();
    await page.keyboard.press('ArrowLeft'); // to "Normalisation"
    await page.keyboard.press('ArrowLeft'); // collapse it
    await page.keyboard.press('ArrowLeft'); // to "Relational databases"
    await page.keyboard.press('ArrowLeft'); // collapse it
    await expect(item(t, 'Relational databases')).toBeFocused();
    await expect(t.getByText('Normalisation', { exact: true })).toBeHidden();
  });
});

test.describe('without JavaScript (FR-93)', () => {
  test.use({ javaScriptEnabled: false });

  test('shows every tree fully expanded, with linked nodes as anchors', async ({ page }) => {
    await page.goto('/demo/index.html');
    for (const node of await page.locator(`${DEEP} .dl-node`).all()) await expect(node).toBeVisible();
    const sample = page.locator(`${SAMPLE} dl-tree`);
    await expect(sample.locator('.dl-node')).toHaveCount(15);
    const link = sample.getByRole('link');
    await expect(link).toHaveCount(1);
    await link.click();
    await expect(page).toHaveURL(new RegExp(`#${SAMPLE_PAGE}$`));
    await expect(page.locator(`[id="${SAMPLE_PAGE}"]`)).toBeInViewport();
  });
});
