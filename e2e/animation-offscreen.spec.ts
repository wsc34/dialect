/**
 * Off-screen pause (WBS 6.2.6; FR-70): an animation pauses when its diagram leaves the viewport
 * or its card closes, and does not resume by itself.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './support/harness.js';

const SWAP = '#g-animation-state';

/** Current times of every animation, read twice a moment apart. */
async function advancing(page: Page): Promise<boolean> {
  const times = () => page.evaluate(() => document.getAnimations().map((a) => Number(a.currentTime)));
  // A pause lands on the next frame (Chromium): wait for any pending one first.
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.ready)));
  const before = await times();
  await page.waitForTimeout(300);
  const after = await times();
  return after.some((t, i) => t !== before[i]);
}

test('scrolling the diagram away pauses it; scrolling back does not resume it (FR-70)', async ({
  page,
  guard,
}) => {
  void guard;
  await page.goto('/demo/index.html');
  await page.locator(`${SWAP} dl-diagram`).scrollIntoViewIfNeeded();
  const group = page.locator(SWAP).getByRole('group', { name: 'Swap and conflicts' });
  // Half speed gives a slow machine time to scroll away while the step still runs.
  await group.getByLabel('Speed').selectOption('0.5');
  await group.getByRole('button', { name: 'Play' }).click();
  await expect(page.locator(`${SWAP} .dl-token`)).toHaveCount(2);
  expect(await advancing(page)).toBe(true);
  await page.evaluate(() => window.scrollTo(0, 0)); // the gallery's top: the swap is far below
  await expect(group.getByRole('button', { name: 'Play' })).toHaveCount(1, { timeout: 3000 });
  expect(await advancing(page)).toBe(false);
  const held = await group.locator('.dl-step-count').textContent();
  await page.locator(`${SWAP} dl-diagram`).scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  expect(await advancing(page)).toBe(false);
  await expect(group.getByRole('button', { name: 'Play' })).toBeVisible();
  await expect(group.locator('.dl-step-count')).toHaveText(held ?? ''); // held where it was
  await group.getByRole('button', { name: 'Play' }).click(); // resumes when asked
  expect(await advancing(page)).toBe(true);
});

test('closing the card pauses it; reopening shows a fresh copy at its start (FR-70)', async ({
  page,
  guard,
}) => {
  void guard;
  await page.goto('/demo/index.html');
  const tree = page.locator('#g-aqa-7517 dl-tree');
  await tree.scrollIntoViewIfNeeded();
  await tree.locator('.dl-has-page .dl-label').first().click();
  const card = page.getByRole('dialog');
  const group = card.getByRole('group', { name: 'Animation 1' });
  await group.getByRole('button', { name: 'Play' }).click();
  await expect(card.locator('.dl-token')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();
  expect(await advancing(page)).toBe(false);
  await tree.locator('.dl-has-page .dl-label').first().click();
  await expect(group.getByRole('button', { name: 'Play' })).toBeVisible();
  // A card is built afresh from its page each time it opens (WBS 3.3.1): nothing carries on.
  await expect(group.locator('.dl-step-count')).toHaveText('4 steps');
  await expect(card.locator('.dl-badge')).toHaveCount(1); // the start state: PC = 0
  expect(await advancing(page)).toBe(false);
});
