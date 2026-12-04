/**
 * Reduced motion (WBS 6.2.5; FR-69; D-036; ADR 004): nothing travels. Each step shows its new
 * state at once with a static ring, still lasts the step time, announces the same caption, and
 * the run ends in the same state as with motion.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './support/harness.js';

const SWAP = '#g-animation-state';

const badges = (page: Page): Promise<Record<string, string>> =>
  page.evaluate((sel) => {
    const gs = [...document.querySelectorAll(`${sel} .dl-badge`)];
    return Object.fromEntries(
      gs.map((g) => [g.getAttribute('data-badge') ?? '', g.querySelector('text')?.textContent ?? '']),
    );
  }, SWAP);

/** Animations that move or change something: any with keyframes. */
const moving = (page: Page): Promise<number> =>
  page.evaluate(
    () =>
      document
        .getAnimations()
        .filter((a) => ((a.effect as KeyframeEffect | null)?.getKeyframes().length ?? 0) > 0).length,
  );

const finishAll = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    for (let i = 0; i < 50 && document.getAnimations().length > 0; i++) {
      for (const a of document.getAnimations()) if (a.playState !== 'paused') a.finish();
      await new Promise((r) => setTimeout(r, 10));
    }
  });

test('under reduced motion a step changes at once, rings, and still lasts the step time (FR-69)', async ({
  page,
  guard,
}) => {
  void guard;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/demo/index.html');
  await page.locator(`${SWAP} dl-diagram`).scrollIntoViewIfNeeded();
  const group = page.locator(SWAP).getByRole('group', { name: 'Swap and conflicts' });
  await group.getByRole('button', { name: 'Play' }).click();
  // At once: the swapped values and the static ring, with no pill and nothing moving.
  await expect(page.locator(`${SWAP} .dl-arrived`)).toHaveCount(2);
  expect(await badges(page)).toEqual({ r1: '8', r2: '3' });
  await expect(page.locator(`${SWAP} .dl-token`)).toHaveCount(0);
  expect(await moving(page)).toBe(0);
  await expect(group.locator('.dl-live')).toHaveText('Step 1: 3 moves R1 → R2; 8 moves R2 → R1');
  // The step still takes its time (900 + 300 ms): half a second on, it is still step 1.
  await page.waitForTimeout(500);
  await expect(group.locator('.dl-step-count')).toHaveText('Step 1 of 5');
  await expect(page.locator(`${SWAP} .dl-arrived`)).toHaveCount(2);
  // And it keeps going, step by step, with nothing moving.
  await expect(group.locator('.dl-step-count')).toHaveText('Step 2 of 5', { timeout: 3000 });
  expect(await moving(page)).toBe(0);
  await finishAll(page);
  expect(await badges(page)).toEqual({ r1: '8', r2: '0' }); // the same end as with motion
  await expect(group.getByRole('button', { name: 'Replay' })).toBeVisible();
});

test('pause and reset work the same under reduced motion', async ({ page, guard }) => {
  void guard;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/demo/index.html');
  await page.locator(`${SWAP} dl-diagram`).scrollIntoViewIfNeeded();
  const group = page.locator(SWAP).getByRole('group', { name: 'Swap and conflicts' });
  await group.getByRole('button', { name: 'Play' }).click();
  await group.getByRole('button', { name: 'Pause' }).click();
  await page.waitForTimeout(1500);
  await expect(group.locator('.dl-step-count')).toHaveText('Step 1 of 5'); // held
  await group.getByRole('button', { name: 'Reset' }).click();
  expect(await badges(page)).toEqual({ r1: '3', r2: '8' });
  await expect(page.locator(`${SWAP} .dl-arrived`)).toHaveCount(0);
});
