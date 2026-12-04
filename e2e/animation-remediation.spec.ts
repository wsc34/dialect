/**
 * M5 audit remediation in the browser (D-106): a card opened again and again keeps one set of
 * controls and unique ids (A5-01); printing shows the first animation's start state whichever
 * tab is open (A5-06); `play()` settles when playback pauses (A5-08).
 */
import type { Page } from '@playwright/test';
import { expect, test } from './support/harness.js';

const FDE = '#g-fetch-decode-execute';

const badges = (page: Page, scope: string): Promise<Record<string, string>> =>
  page.evaluate((sel) => {
    const gs = [...document.querySelectorAll(`${sel} .dl-badge`)];
    return Object.fromEntries(
      gs.map((g) => [g.getAttribute('data-badge') ?? '', g.querySelector('text')?.textContent ?? '']),
    );
  }, scope);

test('opening a card again and again keeps one set of controls and unique ids (A5-01)', async ({
  page,
  guard,
}) => {
  void guard;
  await page.goto('/demo/index.html');
  const tree = page.locator('#g-aqa-7517 dl-tree');
  await tree.scrollIntoViewIfNeeded();
  for (let i = 0; i < 3; i++) {
    await tree.locator('.dl-has-page .dl-label').first().click();
    const card = page.getByRole('dialog');
    await expect(card.getByRole('group', { name: 'Animation 1' })).toHaveCount(1);
    await expect(card.getByRole('tablist')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(card).toBeHidden();
  }
  const duplicates = await page.evaluate(() => {
    const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
    return ids.filter((id, i) => ids.indexOf(id) !== i);
  });
  expect(duplicates).toEqual([]);
});

test('printing shows the first animation at its start, whichever tab is open (A5-06)', async ({
  page,
  guard,
}) => {
  void guard;
  await page.goto('/demo/index.html');
  await page.locator(`${FDE} dl-diagram`).scrollIntoViewIfNeeded();
  const tabs = page.locator(FDE).getByRole('tablist', { name: 'Animations' });
  await tabs.getByRole('tab', { name: 'Execute LDA 5' }).click();
  expect(await badges(page, FDE)).toMatchObject({ pc: '1', cir: 'LDA 5' });
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await expect(tabs.getByRole('tab', { name: 'Fetch' })).toHaveAttribute('aria-selected', 'true');
  expect(await badges(page, FDE)).toEqual({ pc: '0' }); // as the HTML shows it without JavaScript
});

test('play() settles when playback pauses, and again when it ends (A5-08)', async ({ page, guard }) => {
  void guard;
  await page.goto('/demo/index.html');
  await page.locator('#g-animation-state dl-diagram').scrollIntoViewIfNeeded();
  const settled = await page.evaluate(async () => {
    const el = document.querySelector('#g-animation-state dl-animation') as HTMLElement & {
      play(): Promise<void>;
      pause(): void;
    };
    const timeout = new Promise<string>((r) => setTimeout(() => r('pending'), 2000));
    const first = el.play().then(() => 'settled');
    await new Promise((r) => setTimeout(r, 200));
    el.pause();
    const onPause = await Promise.race([first, timeout]);
    for (const a of document.getAnimations()) a.playbackRate = 20; // finish quickly
    const second = el.play().then(() => 'settled');
    const onEnd = await Promise.race([
      second,
      new Promise<string>((r) => setTimeout(() => r('pending'), 10000)),
    ]);
    return [onPause, onEnd];
  });
  expect(settled).toEqual(['settled', 'settled']);
});
