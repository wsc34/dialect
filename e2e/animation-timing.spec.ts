/**
 * Timing accuracy (WBS 6.3.2; FR-65; D-027), measured in Chromium, Firefox and WebKit: the
 * tokens of one step arrive within one frame (17 ms) of each other, even when their routes differ
 * in length, and a step lasts travel plus hold within ±5 %, with the defaults and with
 * `duration=` and `hold=` set on the animation.
 */
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './support/harness.js';

interface Record {
  /** Arrival times (performance.now) of each step's tokens, by step count text. */
  arrivals: { [step: string]: number[] };
  /** When the step count first showed each text. */
  starts: { [step: string]: number };
}

/** Records token arrivals and step starts from now on. */
async function record(group: Locator): Promise<void> {
  await group.locator('.dl-step-count').evaluate((count) => {
    const r: Record = { arrivals: {}, starts: {} };
    (window as unknown as { timing: Record }).timing = r;
    new MutationObserver(() => {
      r.starts[count.textContent ?? ''] ??= performance.now();
    }).observe(count, { childList: true, characterData: true, subtree: true });
    const seen = new WeakSet<Animation>();
    const scan = (): void => {
      for (const a of document.getAnimations()) {
        const target = (a.effect as KeyframeEffect | null)?.target;
        if (seen.has(a) || !(target instanceof Element) || !target.closest('.dl-token')) continue;
        seen.add(a);
        const step = count.textContent ?? '';
        a.addEventListener('finish', () => (r.arrivals[step] ??= []).push(performance.now()));
      }
      requestAnimationFrame(scan);
    };
    scan();
  });
}

const timing = (page: Page): Promise<Record> =>
  page.evaluate(() => (window as unknown as { timing: Record }).timing);

async function open(page: Page, fixture: string, name: string): Promise<Locator> {
  await page.goto('/demo/index.html');
  await page.locator(`#g-${fixture} dl-diagram`).scrollIntoViewIfNeeded();
  const group = page.locator(`#g-${fixture}`).getByRole('group', { name });
  await expect(group).toBeVisible();
  await record(group);
  return group;
}

function stepLengths(r: Record, total: number, steps: number): number[] {
  const at = (n: number): number => r.starts[`Step ${n} of ${total}`] ?? NaN;
  return Array.from({ length: steps }, (_, i) => at(i + 2) - at(i + 1));
}

test('tokens in a step arrive within a frame of each other, on routes of different lengths (FR-65)', async ({
  page,
  guard,
}) => {
  void guard;
  const group = await open(page, 'animation-state', 'Swap and conflicts');
  // Step 2's routes differ: R1 and R2 sit at different distances from Temp.
  const lengths = await page.evaluate(() => {
    const host = document.querySelector('#g-animation-state dl-animation');
    const data = JSON.parse(host?.getAttribute('data-timeline') ?? '{}') as {
      steps: { tokens: { points: [number, number][] }[] }[];
    };
    return (data.steps[1]?.tokens ?? []).map((t) =>
      t.points.slice(1).reduce((sum, p, i) => {
        const q = t.points[i] as [number, number];
        return sum + Math.hypot(p[0] - q[0], p[1] - q[1]);
      }, 0),
    );
  });
  expect(lengths).toHaveLength(2);
  expect(Math.abs((lengths[0] ?? 0) - (lengths[1] ?? 0))).toBeGreaterThan(10);

  await group.getByRole('button', { name: 'Play' }).click();
  await expect(group.locator('.dl-step-count')).toHaveText('Step 4 of 5', { timeout: 6000 });
  const r = await timing(page);
  for (const step of ['Step 1 of 5', 'Step 2 of 5', 'Step 3 of 5']) {
    const times = r.arrivals[step] ?? [];
    expect(times, step).toHaveLength(2);
    expect(Math.max(...times) - Math.min(...times), step).toBeLessThanOrEqual(17);
  }
});

test('a step lasts travel plus hold, within ±5 % (FR-65: 900 + 300 ms by default)', async ({
  page,
  guard,
}) => {
  void guard;
  const group = await open(page, 'animation-state', 'Swap and conflicts');
  await group.getByRole('button', { name: 'Play' }).click();
  await expect(group.locator('.dl-step-count')).toHaveText('Step 4 of 5', { timeout: 6000 });
  for (const ms of stepLengths(await timing(page), 5, 3)) {
    expect(ms).toBeGreaterThanOrEqual(1200 * 0.95);
    expect(ms).toBeLessThanOrEqual(1200 * 1.05);
  }
});

test('duration= and hold= set the pace of an animation (FR-65: 600 + 200 ms)', async ({ page, guard }) => {
  void guard;
  const group = await open(page, 'routing', 'Routing');
  await group.getByRole('button', { name: 'Play' }).click();
  await expect(group.locator('.dl-step-count')).toHaveText('Step 4 of 4', { timeout: 6000 });
  for (const ms of stepLengths(await timing(page), 4, 3)) {
    expect(ms).toBeGreaterThanOrEqual(800 * 0.95);
    expect(ms).toBeLessThanOrEqual(800 * 1.05);
  }
});
