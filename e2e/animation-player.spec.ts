/**
 * The animation player (WBS 6.2.1; FR-63, FR-65, FR-73; ADR 004): tokens set off on one clock
 * and arrive together, the state after each step is written on arrival with a ring on the
 * destination, and pause, resume and reset behave. Driven through the element's methods; the
 * control buttons are WBS 6.2.2. CSP-clean throughout (the guard fails on any violation).
 */
import type { Locator, Page } from '@playwright/test';
import { expect, expectAccessible, test } from './support/harness.js';

const SWAP = '#g-animation-state';

interface Clock {
  readonly start: (number | null)[];
  readonly duration: number[];
}

/** The swap sample's animation, upgraded. */
async function swap(page: Page): Promise<Locator> {
  await page.goto('/demo/index.html');
  const animation = page.locator(`${SWAP} dl-animation`);
  await animation.scrollIntoViewIfNeeded();
  await expect(animation).toHaveAttribute('data-dl-ready', '');
  return animation;
}

const play = (animation: Locator): Promise<void> =>
  animation.evaluate((el) => {
    void (el as HTMLElement & { play(): Promise<void> }).play();
  });

/** Start time and duration of every running token animation. */
const tokenClock = (page: Page): Promise<Clock> =>
  page.evaluate(() => {
    const own = document.getAnimations().filter((a) => {
      const target = (a.effect as KeyframeEffect | null)?.target;
      return target instanceof Element && target.classList.contains('dl-token');
    });
    return {
      start: own.map((a) => (a.startTime === null ? null : Number(a.startTime))),
      duration: own.map((a) => Number(a.effect?.getComputedTiming().duration)),
    };
  });

interface Arrival {
  readonly rings: string[];
  readonly tokens: number;
  readonly badges: Record<string, string>;
}

/**
 * Waits, frame by frame, until `count` elements in `scope` wear the arrival ring (it lasts only
 * the 300 ms hold, shorter than `expect`'s later polling interval), and reads that frame.
 */
async function arrival(page: Page, scope: string, count: number): Promise<Arrival> {
  const handle = await page.waitForFunction(
    ([sel, n]) => {
      const root = document.querySelector(sel as string);
      const rings = [...(root?.querySelectorAll('.dl-arrived') ?? [])];
      if (!root || rings.length !== n) return false;
      return {
        rings: rings.map((r) => r.getAttribute('data-element') ?? ''),
        tokens: root.querySelectorAll('.dl-token').length,
        badges: Object.fromEntries(
          [...root.querySelectorAll('.dl-badge')].map((g) => [
            g.getAttribute('data-badge') ?? '',
            g.querySelector('text')?.textContent ?? '',
          ]),
        ),
      };
    },
    [scope, count] as const,
    { polling: 'raf', timeout: 4000 },
  );
  return (await handle.jsonValue()) as Arrival;
}

const badges = (scope: Locator): Promise<Record<string, string>> =>
  scope
    .locator('.dl-badge')
    .evaluateAll((gs) =>
      Object.fromEntries(
        gs.map((g) => [g.getAttribute('data-badge') ?? '', g.querySelector('text')?.textContent ?? '']),
      ),
    );

test('tokens in one step set off together and arrive together (FR-65)', async ({ page, guard }) => {
  void guard;
  const animation = await swap(page);
  const svg = page.locator(`${SWAP} .dl-diagram-svg`);
  await play(animation);
  await expect(svg.locator('.dl-token')).toHaveCount(2); // step 1: R1 -> R2 and R2 -> R1
  const clock = await tokenClock(page);
  expect(clock.start).toHaveLength(2);
  expect(clock.start[0]).not.toBeNull();
  expect(new Set(clock.start).size).toBe(1); // one start time
  expect(clock.duration).toEqual([900, 900]); // one travel time, so one arrival time
  await expect(svg.locator('.dl-token text')).toHaveText(['3', '8']);
  // Pills sit above every stroke and badge: the token layer is the drawing's last child.
  expect(await svg.evaluate((s) => s.lastElementChild?.classList.contains('dl-tokens'))).toBe(true);
});

test('each arrival writes the new state and rings the destination for the hold (FR-63, FR-73)', async ({
  page,
  guard,
}) => {
  void guard;
  const animation = await swap(page);
  const figure = page.locator(`${SWAP} dl-diagram`);
  expect(await badges(figure)).toEqual({ r1: '3', r2: '8' });
  await play(animation);
  const first = await arrival(page, `${SWAP} dl-diagram`, 2);
  expect(first.rings.sort()).toEqual(['r1', 'r2']);
  expect(first.tokens).toBe(0); // the pills have gone
  expect(first.badges).toEqual({ r1: '8', r2: '3' }); // swapped on arrival
  await expect(figure.locator('.dl-arrived')).toHaveCount(0, { timeout: 3000 }); // the hold only
  await expectAccessible(page, `${SWAP} dl-diagram`);
});

test('plays to the end: the final state matches the timeline, in the drawing and the words', async ({
  page,
  guard,
}) => {
  void guard;
  const animation = await swap(page);
  const figure = page.locator(`${SWAP} dl-diagram`);
  await animation.evaluate((el) => (el as HTMLElement & { play(): Promise<void> }).play());
  expect(await animation.evaluate((el) => (el as HTMLElement & { position: number }).position)).toBe(5);
  // Step 5 sends "?" from an empty Temp: R1 keeps 8. Temp was cleared in step 4.
  expect(await badges(figure)).toEqual({ r1: '8', r2: '0' });
  const words = figure.locator('.dl-diagram-text');
  await expect(words.locator('.dl-value-of[data-element="r1"]')).toHaveText(' (value 8)');
  await expect(words.locator('.dl-value-of[data-element="r2"]')).toHaveText(' (value 0)');
  await expect(words.locator('.dl-value-of[data-element="temp"]')).toHaveCount(0);
  await expect(page.locator(`${SWAP} .dl-diagram-svg`)).toHaveAccessibleDescription(
    'Elements: Registers, containing R1 (value 8), R2 (value 0) and Temp. Connections: wire between R1 and R2; wire between R2 and Temp; wire between Temp and R1.',
  );
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test('pause holds the step where it is; play resumes it', async ({ page, guard }) => {
  void guard;
  const animation = await swap(page);
  await play(animation);
  await expect(page.locator(`${SWAP} .dl-token`)).toHaveCount(2);
  await animation.evaluate((el) => (el as HTMLElement & { pause(): void }).pause());
  // A pause lands on the next frame.
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.ready)));
  const at = await page.evaluate(() => document.getAnimations().map((a) => Number(a.currentTime)));
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => document.getAnimations().map((a) => Number(a.currentTime)))).toEqual(at);
  expect(await page.evaluate(() => document.getAnimations().every((a) => a.playState === 'paused'))).toBe(
    true,
  );
  await play(animation);
  expect((await arrival(page, `${SWAP} dl-diagram`, 2)).badges).toEqual({ r1: '8', r2: '3' });
});

test('reset mid-step returns to the start at once, and play starts again', async ({ page, guard }) => {
  void guard;
  const animation = await swap(page);
  const figure = page.locator(`${SWAP} dl-diagram`);
  await play(animation);
  await expect(figure.locator('.dl-token')).toHaveCount(2);
  await animation.evaluate((el) => {
    const a = el as HTMLElement & { reset(): void; play(): Promise<void> };
    a.reset();
    void a.play(); // straight after: must not be swallowed by the cancelled run
  });
  await expect(figure.locator('.dl-token')).toHaveCount(2);
  expect(await animation.evaluate((el) => (el as HTMLElement & { position: number }).position)).toBe(0);
  await animation.evaluate((el) => (el as HTMLElement & { reset(): void }).reset());
  await expect(figure.locator('.dl-token, .dl-arrived, .dl-highlighted')).toHaveCount(0);
  expect(await badges(figure)).toEqual({ r1: '3', r2: '8' });
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test('the reference sample plays in its card: step 2 sends both tokens to Main Memory together', async ({
  page,
  guard,
}) => {
  void guard;
  await page.goto('/demo/index.html');
  const tree = page.locator('#g-aqa-7517 dl-tree');
  await tree.scrollIntoViewIfNeeded();
  await tree.locator('.dl-has-page .dl-label').first().click();
  const card = page.getByRole('dialog');
  const animation = card.locator('dl-animation');
  await expect(animation).toHaveAttribute('data-dl-ready', '');
  await play(animation);
  expect((await arrival(page, 'dialog dl-diagram', 1)).rings).toEqual(['mar']); // step 1
  await expect(card.locator('.dl-token')).toHaveCount(2, { timeout: 3000 }); // step 2
  await expect(card.locator('.dl-token text')).toHaveText(['0', 'read']);
  const clock = await tokenClock(page);
  expect(new Set(clock.start).size).toBe(1);
  const both = await arrival(page, 'dialog dl-diagram', 1); // both tokens, at one destination
  expect(both.rings).toEqual(['main memory']);
  expect(both.badges['main memory']).toBe('0'); // the first listed value (FR-64)
  await animation.evaluate(async (el) => {
    // Finish quickly: run every remaining animation to its end, step by step.
    const a = el as HTMLElement & { position: number };
    while (a.position < 4) {
      for (const x of document.getAnimations()) x.finish();
      await new Promise((r) => setTimeout(r, 20));
    }
  });
  expect(await badges(card)).toEqual({ pc: '0', mar: '0', 'main memory': '0', mdr: 'inst', cir: 'inst' });
});
