/**
 * Playback controls (WBS 6.2.2; FR-66; D-029): play and pause by button and by clicking the
 * drawing, step forward, step back (instant), reset (instant, without playing), and replay from
 * the start once finished, by mouse and by keyboard. Plus the card's Tab loop over the controls
 * and every other kind of focusable content (A2-11).
 */
import type { Locator, Page } from '@playwright/test';
import { expect, expectAccessible, test } from './support/harness.js';

const SWAP = '#g-animation-state';

async function controls(page: Page): Promise<Locator> {
  await page.goto('/demo/index.html');
  // The controls are built when the diagram comes near the viewport.
  await page.locator(`${SWAP} dl-diagram`).scrollIntoViewIfNeeded();
  const group = page.locator(SWAP).getByRole('group', { name: 'Swap and conflicts' });
  await expect(group).toBeVisible();
  return group;
}

/** Runs every animation to its end until the player stops: skips the waiting. */
const finishAll = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    for (let i = 0; i < 50 && document.getAnimations().length > 0; i++) {
      for (const a of document.getAnimations()) if (a.playState !== 'paused') a.finish();
      await new Promise((r) => setTimeout(r, 10));
    }
  });

const badges = (page: Page): Promise<Record<string, string>> =>
  page
    .locator(`${SWAP} .dl-badge`)
    .evaluateAll((gs) =>
      Object.fromEntries(
        gs.map((g) => [g.getAttribute('data-badge') ?? '', g.querySelector('text')?.textContent ?? '']),
      ),
    );

test('the controls start ready: four buttons and the step count, nothing to step back to', async ({
  page,
  guard,
}) => {
  void guard;
  const group = await controls(page);
  await expect(group.getByRole('button')).toHaveText(['Play', 'Back', 'Next', 'Reset']);
  await expect(group.getByRole('button', { name: 'Step back' })).toHaveAttribute('aria-disabled', 'true');
  await expect(group.getByRole('button', { name: 'Reset' })).toHaveAttribute('aria-disabled', 'true');
  await expect(group.locator('.dl-step-count')).toHaveText('5 steps');
  // On screen the static step list gives way to the controls.
  await expect(page.locator(`${SWAP} .dl-steps`)).toBeHidden();
  // Read in the page: Firefox's page crashed on evaluateAll after the role queries above.
  const sizes = await page.evaluate((sel) => {
    return [...document.querySelectorAll(`${sel} .dl-control`)].map((b) => b.getBoundingClientRect().height);
  }, SWAP);
  expect(sizes).toHaveLength(4);
  for (const h of sizes) expect(h).toBeGreaterThanOrEqual(44);
  await expectAccessible(page, `${SWAP} dl-diagram`);
});

test('play and pause by button; the label follows (FR-66)', async ({ page, guard }) => {
  void guard;
  const group = await controls(page);
  const toggle = group.getByRole('button', { name: 'Play' });
  await toggle.click();
  const pause = group.getByRole('button', { name: 'Pause' });
  await expect(pause).toBeVisible();
  await expect(group.locator('.dl-step-count')).toHaveText('Step 1 of 5');
  await pause.click();
  await expect(group.getByRole('button', { name: 'Play' })).toBeVisible();
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.ready)));
  expect(await page.evaluate(() => document.getAnimations().every((a) => a.playState === 'paused'))).toBe(
    true,
  );
  await group.getByRole('button', { name: 'Play' }).click();
  await finishAll(page);
  await expect(group.getByRole('button', { name: 'Replay' })).toBeVisible();
  await expect(group.locator('.dl-step-count')).toHaveText('Step 5 of 5');
  await expect(group.getByRole('button', { name: 'Next step' })).toHaveAttribute('aria-disabled', 'true');
  expect(await badges(page)).toEqual({ r1: '8', r2: '0' });
});

test('clicking the drawing plays and pauses too', async ({ page, guard }) => {
  void guard;
  const group = await controls(page);
  const drawing = page.locator(`${SWAP} .dl-diagram-scroll`);
  await drawing.click();
  await expect(group.getByRole('button', { name: 'Pause' })).toBeVisible();
  await drawing.click();
  await expect(group.getByRole('button', { name: 'Play' })).toBeVisible();
});

test('step forward plays one step and stops; step back restores the state at once (D-029)', async ({
  page,
  guard,
}) => {
  void guard;
  const group = await controls(page);
  await group.getByRole('button', { name: 'Next step' }).click();
  await expect(page.locator(`${SWAP} .dl-token`)).toHaveCount(2); // it animates
  await finishAll(page);
  await expect(group.locator('.dl-step-count')).toHaveText('Step 1 of 5');
  expect(await badges(page)).toEqual({ r1: '8', r2: '3' });
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0); // and stops
  await group.getByRole('button', { name: 'Next step' }).click();
  await finishAll(page);
  await expect(group.locator('.dl-step-count')).toHaveText('Step 2 of 5');
  await group.getByRole('button', { name: 'Step back' }).click();
  await expect(group.locator('.dl-step-count')).toHaveText('Step 1 of 5');
  expect(await badges(page)).toEqual({ r1: '8', r2: '3' }); // Temp emptied again
  // Step back during a step returns to the state before it.
  await group.getByRole('button', { name: 'Play' }).click();
  await expect(page.locator(`${SWAP} .dl-token`)).toHaveCount(2);
  await group.getByRole('button', { name: 'Step back' }).click();
  await expect(page.locator(`${SWAP} .dl-token`)).toHaveCount(0);
  await expect(group.locator('.dl-step-count')).toHaveText('Step 1 of 5');
  expect(await badges(page)).toEqual({ r1: '8', r2: '3' });
  await expect(group.getByRole('button', { name: 'Play' })).toBeVisible();
});

test('reset returns to the start without playing; replay starts from the start', async ({ page, guard }) => {
  void guard;
  const group = await controls(page);
  await group.getByRole('button', { name: 'Play' }).click();
  await finishAll(page);
  await group.getByRole('button', { name: 'Reset' }).click();
  await expect(group.locator('.dl-step-count')).toHaveText('5 steps');
  expect(await badges(page)).toEqual({ r1: '3', r2: '8' });
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await group.getByRole('button', { name: 'Play' }).click();
  await finishAll(page);
  await group.getByRole('button', { name: 'Replay' }).click();
  await expect(group.locator('.dl-step-count')).toHaveText('Step 1 of 5'); // from the start again
  await expect(page.locator(`${SWAP} .dl-token text`)).toHaveText(['3', '8']);
});

test('every control works from the keyboard, and focus stays put as labels change', async ({
  page,
  guard,
}) => {
  void guard;
  const group = await controls(page);
  const toggle = group.locator('.dl-control-play');
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveText('Pause');
  await expect(toggle).toBeFocused();
  await page.keyboard.press(' ');
  await expect(toggle).toHaveText('Play');
  await page.keyboard.press('Tab'); // Back
  await page.keyboard.press('Tab'); // Next
  const next = group.getByRole('button', { name: 'Next step' });
  await expect(next).toBeFocused();
  // Through to the end with Next: it becomes unavailable but keeps focus.
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press('Enter');
    await finishAll(page);
  }
  await expect(group.locator('.dl-step-count')).toHaveText('Step 5 of 5');
  await expect(next).toHaveAttribute('aria-disabled', 'true');
  await expect(next).toBeFocused();
  await page.keyboard.press('Enter'); // does nothing
  await expect(group.locator('.dl-step-count')).toHaveText('Step 5 of 5');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter'); // Step back
  await expect(group.locator('.dl-step-count')).toHaveText('Step 4 of 5');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter'); // Reset
  await expect(group.locator('.dl-step-count')).toHaveText('5 steps');
});

test('in a card, Tab reaches the controls and every focusable kind, skipping tabindex=-1 (A2-11)', async ({
  page,
  guard,
}) => {
  void guard;
  await page.goto('/demo/index.html');
  const tree = page.locator('#g-aqa-7517 dl-tree');
  await tree.scrollIntoViewIfNeeded();
  await tree.locator('.dl-has-page .dl-label').first().click();
  const card = page.getByRole('dialog');
  await expect(card.getByRole('group', { name: 'Animation 1' })).toBeVisible();
  // Content an embedder might add around Dialect's own.
  await card.locator('dl-animation').evaluate((el) => {
    const add = (html: [string, Record<string, string>, string?]): void => {
      const [tag, attrs, text] = html;
      const e = document.createElement(tag);
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
      if (text) e.textContent = text;
      el.after(e);
    };
    add(['button', { id: 'x-skip', tabindex: '-1' }, 'skip me']);
    add(['div', { id: 'x-edit', contenteditable: 'true' }, 'editable']);
    add(['iframe', { id: 'x-frame', title: 'frame' }]);
    const details = document.createElement('details');
    details.id = 'x-details';
    for (const t of ['first', 'second']) {
      const s = document.createElement('summary');
      s.textContent = t;
      details.append(s);
    }
    el.after(details);
  });
  const reached: string[] = [];
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    const id = await page.evaluate(() => {
      const a = document.activeElement as HTMLElement | null;
      return (
        a?.id || a?.getAttribute('aria-label') || a?.textContent?.trim().slice(0, 20) || a?.tagName || ''
      );
    });
    if (reached.includes(id)) break;
    reached.push(id);
  }
  for (const name of ['Play', 'Step back', 'Next step', 'Reset', 'x-edit', 'x-frame', 'first']) {
    expect(reached, name).toContain(name);
  }
  expect(reached).not.toContain('x-skip');
  expect(reached).not.toContain('second');
});
