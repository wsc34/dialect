/**
 * Speed control (WBS 6.2.7; FR-67; D-027): 0.5×, 1× and 2×. A step's length scales by the factor,
 * and every animation in a step keeps one rate, so tokens still arrive together.
 */
import type { Locator, Page } from '@playwright/test';
import { expect, expectAccessible, test } from './support/harness.js';

const SWAP = '#g-animation-state';

async function controls(page: Page): Promise<Locator> {
  await page.goto('/demo/index.html');
  await page.locator(`${SWAP} dl-diagram`).scrollIntoViewIfNeeded();
  const group = page.locator(SWAP).getByRole('group', { name: 'Swap and conflicts' });
  await expect(group).toBeVisible();
  return group;
}

/**
 * One step's length: from the second step starting to the third. The first step is not used,
 * since an engine can stall once on the first pill (a font loading, code warming up), and the
 * player then starts afresh rather than jump ahead (A5-02).
 */
async function stepLength(page: Page, group: Locator): Promise<number> {
  await group.locator('.dl-step-count').evaluate((count) => {
    const w = window as unknown as { marks: Record<string, number> };
    w.marks = {};
    new MutationObserver(() => {
      w.marks[count.textContent ?? ''] ??= performance.now();
    }).observe(count, { childList: true, characterData: true, subtree: true });
  });
  await group.getByRole('button', { name: 'Play' }).click();
  await expect(group.locator('.dl-step-count')).toHaveText('Step 3 of 5', { timeout: 9000 });
  return page.evaluate(() => {
    const m = (window as unknown as { marks: Record<string, number> }).marks;
    return (m['Step 3 of 5'] ?? 0) - (m['Step 2 of 5'] ?? 0);
  });
}

test('speed is a labelled choice of 0.5×, 1× and 2×, at 1× to begin', async ({ page, guard }) => {
  void guard;
  const group = await controls(page);
  const speed = group.getByLabel('Speed');
  await expect(speed.locator('option')).toHaveText(['0.5×', '1×', '2×']);
  await expect(speed).toHaveValue('1');
  await expectAccessible(page, `${SWAP} dl-diagram`);
});

test('2× halves a step and 0.5× doubles it (FR-67)', async ({ page, guard }) => {
  void guard;
  let group = await controls(page);
  await group.getByLabel('Speed').selectOption('2');
  const fast = await stepLength(page, group);
  expect(fast).toBeGreaterThanOrEqual(600 * 0.95); // 1200 ms ÷ 2, within ±5 % (A5-02)
  expect(fast).toBeLessThanOrEqual(600 * 1.05);
  group = await controls(page);
  await group.getByLabel('Speed').selectOption('0.5');
  const slow = await stepLength(page, group);
  expect(slow).toBeGreaterThanOrEqual(2400 * 0.95); // 1200 ms × 2, within ±5 %
  expect(slow).toBeLessThanOrEqual(2400 * 1.05);
});

test('a change mid-step applies to every token at once, so they still arrive together', async ({
  page,
  guard,
}) => {
  void guard;
  const group = await controls(page);
  await group.getByRole('button', { name: 'Play' }).click();
  await expect(page.locator(`${SWAP} .dl-token`)).toHaveCount(2);
  // Paused mid-travel, so a slow machine cannot reach the hold before the change lands.
  await group.getByRole('button', { name: 'Pause' }).click();
  await expect(page.locator(`${SWAP} .dl-token`)).toHaveCount(2);
  await group.getByLabel('Speed').selectOption('2');
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.ready)));
  const clock = await page.evaluate(() =>
    document.getAnimations().map((a) => ({
      rate: a.playbackRate,
      start: Number(a.startTime),
      time: Number(a.currentTime),
    })),
  );
  expect(clock.map((c) => c.rate)).toEqual([2, 2]);
  expect(Math.abs((clock[0]?.time ?? 0) - (clock[1]?.time ?? 0))).toBeLessThan(1); // in step
  await group.getByRole('button', { name: 'Play' }).click();
  await expect(group.locator('.dl-step-count')).toHaveText('Step 2 of 5', { timeout: 3000 });
  // The next step runs at the chosen speed too, in whichever phase it has reached.
  const rates = await page.evaluate(() => document.getAnimations().map((a) => a.playbackRate));
  expect(rates.length).toBeGreaterThan(0);
  expect(rates.every((r) => r === 2)).toBe(true);
});
