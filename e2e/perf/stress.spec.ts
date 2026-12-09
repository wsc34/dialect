/**
 * NFR-04 on the stress document (WBS 8.1.1; A2-15). Chromium, with the CPU slowed 4× for the
 * runtime figures, as NFR-04 asks. Every figure is written to e2e/.out/perf/nfr-04.json (and
 * printed); a figure over its budget fails the test. The budgets are set for GitHub Actions'
 * ubuntu-latest, where CI runs this alone (`pnpm perf`); figures from other machines are a guide.
 *
 *   (a) CLI build ≤ 3 s                     (b) LCP ≤ 1.5 s, TBT ≤ 200 ms, CLS ≤ 0.1 on load
 *   (c) click to card ≤ 100 ms, INP ≤ 200 ms (d) median ≥ 55 fps, no long task > 50 ms, animating
 *   (e) no card, diagram or animation is built before it is needed
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import type { CDPSession, Page } from '@playwright/test';
import { expect, test } from '../support/harness.js';
import { STRESS, stressDocument } from '../support/stress.js';

const OUT = 'e2e/.out/perf';
const BUDGET = {
  buildMs: 3000,
  lcpMs: 1500,
  tbtMs: 200,
  cls: 0.1, // "good" in Core Web Vitals; NFR-04 sets none, D-122 adopts it (A2-15)
  clickToCardMs: 100,
  inpMs: 200,
  medianFps: 55,
  longestTaskWhileAnimatingMs: 50,
} as const;

const figures: Record<string, number | string> = {};
/** Section n's label, not section 1n's. */
const sectionName = (n: number): RegExp => new RegExp(`^\\s*${n} Section ${n}(?!\\d)`);

test.describe.configure({ mode: 'serial' });

test.beforeAll(() => {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}/stress.md`, stressDocument());
  // (a) The whole command, as an author runs it: Node start-up, read, compile, inline, write.
  const runs = [0, 1, 2].map(() => {
    const t0 = performance.now();
    execFileSync(
      process.execPath,
      ['packages/cli/bin/dialect.js', 'build', `${OUT}/stress.md`, '-o', `${OUT}/stress.html`],
      {
        stdio: 'ignore',
      },
    );
    return performance.now() - t0;
  });
  figures['buildMs'] = Math.round(Math.min(...runs));
});

test.afterAll(() => {
  writeFileSync(`${OUT}/nfr-04.json`, JSON.stringify({ budgets: BUDGET, figures }, null, 2) + '\n');
  console.log('NFR-04 figures:', JSON.stringify(figures));
});

/** Observers for the load figures, installed before any page script runs. */
const OBSERVE = `
  window.__perf = { lcp: 0, shifts: [], longtasks: [], frames: [], events: [] };
  new PerformanceObserver((l) => { for (const e of l.getEntries()) __perf.lcp = e.startTime; })
    .observe({ type: 'largest-contentful-paint', buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) __perf.shifts.push([e.startTime, e.value]); })
    .observe({ type: 'layout-shift', buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) __perf.longtasks.push([e.startTime, e.duration]); })
    .observe({ type: 'longtask', buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) __perf.frames.push([e.startTime, e.blockingDuration]); })
    .observe({ type: 'long-animation-frame', buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.interactionId) __perf.events.push([e.name, e.duration]); })
    .observe({ type: 'event', durationThreshold: 16, buffered: true });
`;

async function open(page: Page): Promise<CDPSession> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(OBSERVE);
  await page.goto(`/${OUT}/stress.html`, { waitUntil: 'load' });
  await page.waitForTimeout(3000); // quiet time after load: deferred work and late shifts land here
  return cdp;
}

test.beforeEach(({ browserName }) => {
  test.skip(browserName !== 'chromium', 'CPU throttling and the performance entries used are Chromium-only');
});

test('(b, e) loads within budget, and builds nothing before it is needed', async ({ page }) => {
  await open(page);
  const load = await page.evaluate(() => {
    const p = (
      window as unknown as {
        __perf: {
          lcp: number;
          shifts: [number, number][];
          longtasks: [number, number][];
          frames: [number, number][];
        };
      }
    ).__perf;
    const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0;
    // CLS: the largest session window (shifts under 1 s apart, at most 5 s long).
    let cls = 0;
    let session = 0;
    let first = -Infinity;
    let last = -Infinity;
    for (const [t, v] of p.shifts) {
      if (t - last > 1000 || t - first > 5000) {
        session = 0;
        first = t;
      }
      session += v;
      last = t;
      cls = Math.max(cls, session);
    }
    // TBT from long tasks, cross-checked with long animation frames' blocking time; the larger counts.
    const tbt = p.longtasks.filter(([t]) => t >= fcp).reduce((sum, [, d]) => sum + Math.max(0, d - 50), 0);
    const loafBlocking = p.frames.filter(([t]) => t >= fcp).reduce((sum, [, b]) => sum + b, 0);
    const count = (sel: string) => document.querySelectorAll(sel).length;
    const near = (sel: string) =>
      [...document.querySelectorAll(sel)].every((e) => e.getBoundingClientRect().top < innerHeight + 200);
    return {
      lcpMs: Math.round(p.lcp),
      fcpMs: Math.round(fcp),
      tbtMs: Math.round(Math.max(tbt, loafBlocking)),
      tbtFromLongTasksMs: Math.round(tbt),
      blockingFromLongFramesMs: Math.round(loafBlocking),
      cls: Math.round(cls * 1000) / 1000,
      diagrams: count('dl-diagram'),
      diagramsStarted: count('dl-diagram[data-dl-ready]'),
      startedDiagramsNearView: near('dl-diagram[data-dl-ready]'),
      animationsStarted: count('dl-animation[data-dl-ready]'),
      // An animation starts with its diagram (its controls go under the drawing, WBS 6.2.2).
      startedAnimationsWithTheirDiagram: [
        ...document.querySelectorAll<HTMLElement>('dl-animation[data-dl-ready]'),
      ].every((a) => document.getElementById(a.dataset['for'] ?? '')?.hasAttribute('data-dl-ready') === true),
      cardOpen: count('dialog.dl-card[open]'),
      cardContent: count('dialog.dl-card .dl-card-body > *'),
      pagesHeld: count('dl-page[data-dl-ready]'),
    };
  });
  Object.assign(figures, {
    lcpMs: load.lcpMs,
    fcpMs: load.fcpMs,
    tbtMs: load.tbtMs,
    tbtFromLongTasksMs: load.tbtFromLongTasksMs,
    blockingFromLongFramesMs: load.blockingFromLongFramesMs,
    cls: load.cls,
    diagramsStartedOnLoad: `${load.diagramsStarted} of ${load.diagrams}`,
    animationsStartedOnLoad: `${load.animationsStarted} of ${STRESS.animations}`,
  });
  // (e): only what is near the viewport has started; no card is built; pages are only held.
  expect(load.diagrams).toBe(STRESS.diagrams / 2); // the other half are inside card templates
  expect(load.diagramsStarted).toBeLessThan(load.diagrams);
  expect(load.startedDiagramsNearView).toBe(true);
  expect(load.startedAnimationsWithTheirDiagram).toBe(true);
  expect(load.cardOpen + load.cardContent).toBe(0);
  // (b)
  expect(load.lcpMs).toBeLessThanOrEqual(BUDGET.lcpMs);
  expect(load.tbtMs).toBeLessThanOrEqual(BUDGET.tbtMs);
  expect(load.cls).toBeLessThanOrEqual(BUDGET.cls);
  expect(figures['buildMs'] as number).toBeLessThanOrEqual(BUDGET.buildMs); // (a)
});

test('(c) opens a card within budget, and interactions stay responsive', async ({ page }) => {
  await open(page);
  const tree = page.locator('dl-tree');
  await expect(tree).toHaveAttribute('data-dl-ready', '');
  const times: number[] = [];
  for (const section of [1, 6, 11]) {
    // Focus the section (a chart node with children), then open its page from the focused node.
    await tree.locator('.dl-chart-child', { hasText: sectionName(section) }).click();
    const current = tree.locator('.dl-chart-current.dl-has-page');
    await expect(current).toContainText(sectionName(section));
    const ms = await current.evaluate(
      (node) =>
        new Promise<number>((resolve) => {
          const dialog = () => document.querySelector<HTMLDialogElement>('dialog.dl-card');
          node.addEventListener(
            'click',
            (event) => {
              const at = event.timeStamp;
              const check = () => {
                const d = dialog();
                if (d?.open && d.querySelector('.dl-card-body > *'))
                  requestAnimationFrame(() => resolve(performance.now() - at)); // the frame that shows it
                else requestAnimationFrame(check);
              };
              check();
            },
            { once: true, capture: true },
          );
          (node as HTMLElement).click();
        }),
    );
    times.push(Math.round(ms));
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog.dl-card[open]')).toHaveCount(0);
    // Back to the root for the next section.
    await tree.locator('.dl-chart-trail button').first().click();
  }
  // A card holding a diagram and its animation: open it and step the animation.
  await tree.locator('.dl-chart-child', { hasText: sectionName(1) }).click();
  await tree.locator('.dl-chart-current.dl-has-page').click();
  const card = page.locator('dialog.dl-card[open]');
  await card.getByRole('button', { name: 'Next' }).click();
  await card.getByRole('button', { name: 'Next' }).click();
  await page.keyboard.press('Escape');
  const inp = await page.evaluate(() =>
    Math.max(
      0,
      ...(window as unknown as { __perf: { events: [string, number][] } }).__perf.events.map(([, d]) => d),
    ),
  );
  figures['clickToCardMs'] = Math.max(...times);
  figures['clickToCardRunsMs'] = times.join(', ');
  figures['inpMs'] = Math.round(inp);
  expect(Math.max(...times)).toBeLessThanOrEqual(BUDGET.clickToCardMs);
  expect(inp).toBeLessThanOrEqual(BUDGET.inpMs);
});

test('(d) animates smoothly, with no long task', async ({ page }) => {
  await open(page);
  // The eighth diagram in the document (author id doc-8; ids are prefixed in the output).
  const figure = page.locator('dl-diagram').filter({ hasText: 'Processor and memory 8' });
  await figure.scrollIntoViewIfNeeded();
  await expect(figure).toHaveAttribute('data-dl-ready', '');
  await page.waitForTimeout(500);
  const play = figure.getByRole('button', { name: 'Play' }).first();
  // Start counting and playing together.
  const measured = await Promise.all([
    page.evaluate(
      () =>
        new Promise<{ fps: number; longest: number; frames: number }>((resolve) => {
          const frames: number[] = [];
          const tasks: number[] = [];
          // Long tasks, and long animation frames' longest script-blocking stretch.
          const obs = new PerformanceObserver((l) =>
            tasks.push(
              ...l
                .getEntries()
                .map((e) =>
                  e.entryType === 'longtask'
                    ? e.duration
                    : 50 + (e as unknown as { blockingDuration: number }).blockingDuration,
                ),
            ),
          );
          obs.observe({ entryTypes: ['longtask', 'long-animation-frame'] });
          const start = performance.now();
          const tick = (t: number) => {
            frames.push(t);
            if (t - start < 3000) requestAnimationFrame(tick);
            else {
              obs.disconnect();
              const gaps = frames
                .slice(1)
                .map((f, i) => f - (frames[i] as number))
                .sort((a, b) => a - b);
              const median = gaps[Math.floor(gaps.length / 2)] ?? 1000;
              resolve({
                fps: Math.round((1000 / median) * 10) / 10,
                longest: Math.round(Math.max(0, ...tasks)),
                frames: frames.length,
              });
            }
          };
          requestAnimationFrame(tick);
        }),
    ),
    play.click(),
  ]);
  const m = measured[0];
  figures['medianFps'] = m.fps;
  figures['longestTaskWhileAnimatingMs'] = m.longest;
  await expect(figure.locator('.dl-token').first()).toBeAttached();
  expect(m.fps).toBeGreaterThanOrEqual(BUDGET.medianFps);
  expect(m.longest).toBeLessThanOrEqual(BUDGET.longestTaskWhileAnimatingMs);
});
