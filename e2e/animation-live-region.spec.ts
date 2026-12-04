/**
 * Captions and the live region (WBS 6.2.4; FR-68; D-030): the step on show's caption under the
 * controls, and each step's caption announced once through a polite live region as it starts.
 */
import type { Locator, Page } from '@playwright/test';
import { expect, expectAccessible, test } from './support/harness.js';

const SWAP = '#g-animation-state';
const CAPTIONS = [
  'Step 1: 3 moves R1 → R2; 8 moves R2 → R1',
  'Step 2: 8 moves R1 → Temp; 3 moves R2 → Temp',
  'Step 3: check is signalled R1 → Temp; R2 set to 0; 8 moves R1 → R2; Temp highlighted',
  'Step 4: Temp cleared',
  'Step 5: ? moves Temp → R1',
];

async function controls(page: Page): Promise<Locator> {
  await page.goto('/demo/index.html');
  await page.locator(`${SWAP} dl-diagram`).scrollIntoViewIfNeeded();
  const group = page.locator(SWAP).getByRole('group', { name: 'Swap and conflicts' });
  await expect(group).toBeVisible();
  // Record every text the live region is given, in order.
  await group.locator('.dl-live').evaluate((live) => {
    const said: string[] = [];
    (window as unknown as { said: string[] }).said = said;
    new MutationObserver(() => said.push(live.textContent ?? '')).observe(live, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  });
  return group;
}

const said = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as { said: string[] }).said.filter((s) => s !== ''));

const finishAll = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    for (let i = 0; i < 50 && document.getAnimations().length > 0; i++) {
      for (const a of document.getAnimations()) if (a.playState !== 'paused') a.finish();
      await new Promise((r) => setTimeout(r, 10));
    }
  });

test('each step is announced once, as it starts, through a polite live region (FR-68)', async ({
  page,
  guard,
}) => {
  void guard;
  const group = await controls(page);
  const live = group.locator('.dl-live');
  await expect(live).toHaveAttribute('aria-live', 'polite');
  await expect(live).toHaveAttribute('aria-atomic', 'true');
  await group.getByRole('button', { name: 'Play' }).click();
  await expect(live).toHaveText(CAPTIONS[0] as string);
  await finishAll(page);
  expect(await said(page)).toEqual(CAPTIONS);
});

test('the caption of the step on show is under the controls', async ({ page, guard }) => {
  void guard;
  const group = await controls(page);
  const caption = group.locator('.dl-caption');
  await expect(caption).toHaveText('');
  await group.getByRole('button', { name: 'Next step' }).click();
  await expect(caption).toHaveText(CAPTIONS[0] as string); // while it plays
  await finishAll(page);
  await expect(caption).toHaveText(CAPTIONS[0] as string); // and after
  const box = await caption.boundingBox();
  const buttons = await group.getByRole('button', { name: 'Play' }).boundingBox();
  expect(box && buttons && box.y >= buttons.y + buttons.height).toBe(true); // below the buttons
  await expectAccessible(page, `${SWAP} dl-diagram`);
});

test('step back and reset say where they went', async ({ page, guard }) => {
  void guard;
  const group = await controls(page);
  for (let i = 0; i < 2; i++) {
    await group.getByRole('button', { name: 'Next step' }).click();
    await finishAll(page);
  }
  await group.getByRole('button', { name: 'Step back' }).click();
  await expect(group.locator('.dl-live')).toHaveText(CAPTIONS[0] as string);
  await expect(group.locator('.dl-caption')).toHaveText(CAPTIONS[0] as string);
  await group.getByRole('button', { name: 'Reset' }).click();
  await expect(group.locator('.dl-live')).toHaveText('Back to the start');
  await expect(group.locator('.dl-caption')).toHaveText('');
  expect(await said(page)).toEqual([CAPTIONS[0], CAPTIONS[1], CAPTIONS[0], 'Back to the start']);
});
