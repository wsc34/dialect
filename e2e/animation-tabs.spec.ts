/**
 * Several animations on one diagram (WBS 6.2.3; FR-61; D-031): a tab per animation above the
 * controls, each playing independently from its own start state, with the ARIA tabs keyboard.
 */
import type { Locator, Page } from '@playwright/test';
import { expect, expectAccessible, test } from './support/harness.js';

const FDE = '#g-fetch-decode-execute';

async function tabs(page: Page): Promise<Locator> {
  await page.goto('/demo/index.html');
  await page.locator(`${FDE} dl-diagram`).scrollIntoViewIfNeeded();
  const list = page.locator(FDE).getByRole('tablist', { name: 'Animations' });
  await expect(list).toBeVisible();
  return list;
}

const finishAll = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    for (let i = 0; i < 50 && document.getAnimations().length > 0; i++) {
      for (const a of document.getAnimations()) if (a.playState !== 'paused') a.finish();
      await new Promise((r) => setTimeout(r, 10));
    }
  });

const badges = (page: Page): Promise<Record<string, string>> =>
  page.evaluate((sel) => {
    const gs = [...document.querySelectorAll(`${sel} .dl-badge`)];
    return Object.fromEntries(
      gs.map((g) => [g.getAttribute('data-badge') ?? '', g.querySelector('text')?.textContent ?? '']),
    );
  }, FDE);

test('two animations: a tab each, the first chosen, one panel of controls shown (FR-61)', async ({
  page,
  guard,
}) => {
  void guard;
  const list = await tabs(page);
  await expect(list.getByRole('tab')).toHaveText(['Fetch', 'Execute LDA 5']);
  await expect(list.getByRole('tab', { name: 'Fetch' })).toHaveAttribute('aria-selected', 'true');
  const panel = page.locator(FDE).getByRole('tabpanel', { name: 'Fetch' });
  await expect(panel.getByRole('button', { name: 'Play' })).toBeVisible();
  await expect(page.locator(FDE).getByRole('tabpanel')).toHaveCount(1); // the other is hidden
  expect(await badges(page)).toEqual({ pc: '0' });
  await expectAccessible(page, `${FDE} dl-diagram`);
});

test('each animation plays from its own start state, independently', async ({ page, guard }) => {
  void guard;
  const list = await tabs(page);
  await list.getByRole('tab', { name: 'Execute LDA 5' }).click();
  expect(await badges(page)).toEqual({ pc: '1', cir: 'LDA 5' });
  const execute = page.locator(FDE).getByRole('tabpanel', { name: 'Execute LDA 5' });
  await execute.getByRole('button', { name: 'Play' }).click();
  await finishAll(page);
  await expect(execute.locator('.dl-step-count')).toHaveText('Step 4 of 4');
  expect(await badges(page)).toMatchObject({ acc: '7', mdr: '7', mar: '5' });

  // Back to Fetch: its own start, its own controls from the beginning.
  await list.getByRole('tab', { name: 'Fetch' }).click();
  expect(await badges(page)).toEqual({ pc: '0' });
  const fetch = page.locator(FDE).getByRole('tabpanel', { name: 'Fetch' });
  await expect(fetch.locator('.dl-step-count')).toHaveText('4 steps');
  await fetch.getByRole('button', { name: 'Play' }).click();
  await finishAll(page);
  expect(await badges(page)).toMatchObject({ pc: '1', cir: 'LDA 5', mdr: 'LDA 5' });

  // Switching mid-play stops the other animation at once.
  await list.getByRole('tab', { name: 'Execute LDA 5' }).click();
  await execute.getByRole('button', { name: 'Play' }).click();
  await expect(page.locator(`${FDE} .dl-token`)).toHaveCount(1);
  await list.getByRole('tab', { name: 'Fetch' }).click();
  await expect(page.locator(`${FDE} .dl-token`)).toHaveCount(0);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  expect(await badges(page)).toEqual({ pc: '0' });
});

test('the tabs are one tab stop with arrow keys, Home and End; the drawing plays the chosen one', async ({
  page,
  guard,
}) => {
  void guard;
  const list = await tabs(page);
  const [fetch, execute] = [
    list.getByRole('tab', { name: 'Fetch' }),
    list.getByRole('tab', { name: 'Execute LDA 5' }),
  ];
  await expect(execute).toHaveAttribute('tabindex', '-1');
  await fetch.focus();
  await page.keyboard.press('ArrowRight');
  await expect(execute).toBeFocused();
  await expect(execute).toHaveAttribute('aria-selected', 'true');
  expect(await badges(page)).toEqual({ pc: '1', cir: 'LDA 5' });
  await page.keyboard.press('ArrowRight'); // wraps
  await expect(fetch).toBeFocused();
  await page.keyboard.press('End');
  await expect(execute).toBeFocused();
  await page.keyboard.press('Home');
  await expect(fetch).toHaveAttribute('aria-selected', 'true');
  // Tab leaves the tab row for the chosen panel's first button.
  await page.keyboard.press('Tab');
  await expect(
    page.locator(FDE).getByRole('tabpanel', { name: 'Fetch' }).getByRole('button', { name: 'Play' }),
  ).toBeFocused();
  await page.locator(`${FDE} .dl-diagram-scroll`).click();
  await expect(
    page.locator(FDE).getByRole('tabpanel', { name: 'Fetch' }).getByRole('button', { name: 'Pause' }),
  ).toBeVisible();
});
