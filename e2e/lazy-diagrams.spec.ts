/**
 * Lazy diagrams (WBS 5.3.3, FR-59 as amended by D-090). Every diagram ships as inline SVG in its
 * start state (ADR 002), so it works without JavaScript and in print. The browser skips painting
 * one until it comes near the viewport (`content-visibility: auto`), and its runtime element
 * upgrades only then. Its box keeps its size throughout, so nothing moves as diagrams appear.
 *
 * The page is a long document of 30 diagrams, built here with the compiled library (the full
 * stress document is WBS 8.1.1).
 */
import MarkdownIt from 'markdown-it';
import type { Page } from '@playwright/test';
import { compile } from '../packages/core/dist/index.js';
import { expect, test } from './support/harness.js';

const COUNT = 30;

function longDocument(): string {
  const markdownIt = new MarkdownIt();
  const host = { renderBlocks: (md: string) => markdownIt.render(md) };
  const filler = 'A paragraph between diagrams, long enough to push the next one out of view. '.repeat(12);
  const blocks = Array.from({ length: COUNT }, (_, i) =>
    [
      `## Section ${i + 1}`,
      '',
      filler,
      '',
      '```diagram title="Diagram ' + String(i + 1) + '"',
      // Every other diagram is wider than the page, so it scrolls (and prints scaled down).
      i % 2 ? 'box CPU: PC, MAR, MDR, CIR' : 'box CPU: Registers, ALU',
      i % 2 ? '' : 'box Registers: R0, R1, R2, R3, R4, R5, R6, R7',
      'box Main Memory',
      i % 2 ? 'wire PC -> MAR' : 'wire R1 -> ALU',
      i % 2 ? 'bus data: MDR <-> Main Memory' : 'bus data: R6 <-> Main Memory',
      '```',
      '',
      filler,
    ].join('\n'),
  );
  const { html } = compile(blocks.join('\n\n'), host, { file: 'lazy.md', idPrefix: 'lazy' });
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'">
<title>Lazy diagrams</title>
<link rel="stylesheet" href="/packages/core/dist/runtime/dialect.css">
<script src="/packages/core/dist/runtime/dialect.js" defer></script>
</head><body><main>${html}</main></body></html>`;
}

const PAGE = longDocument();

/** Opens the long document, recording each diagram's skipped and rendered states from the start. */
async function open(page: Page): Promise<void> {
  await page.addInitScript(() => {
    // Ids of diagrams painted at least once (a diagram is skipped again once it scrolls away).
    const painted = new Set<string>();
    (window as unknown as { __dlPainted: Set<string> }).__dlPainted = painted;
    document.addEventListener(
      'contentvisibilityautostatechange',
      (e) => {
        const id = (e.target as Element).closest('dl-diagram')?.id;
        if (id && !(e as Event & { skipped: boolean }).skipped) painted.add(id);
      },
      true,
    );
  });
  await page.route('**/__lazy.html', (route) => route.fulfill({ contentType: 'text/html', body: PAGE }));
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/__lazy.html');
  await page.evaluate(() => document.fonts.ready);
}

const painted = (page: Page): Promise<number> =>
  page.evaluate(() => (window as unknown as { __dlPainted: Set<string> }).__dlPainted.size);
const upgraded = (page: Page): Promise<number> => page.locator('dl-diagram[data-dl-ready]').count();

test('off-screen diagrams are not painted or started until they come into view (FR-59)', async ({
  page,
  guard,
}) => {
  void guard;
  await open(page);
  // Every diagram is in the page as SVG from the start (ADR 002: no JavaScript needed).
  await expect(page.locator('dl-diagram svg.dl-diagram-svg')).toHaveCount(COUNT);
  // ...but only those near the viewport are painted and upgraded.
  await expect.poll(() => upgraded(page)).toBeGreaterThan(0);
  expect(await painted(page)).toBeLessThanOrEqual(3);
  expect(await upgraded(page)).toBeLessThanOrEqual(3);

  // Scrolling through paints and upgrades each one as it arrives, without moving anything.
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  let seen = await painted(page);
  for (const diagram of await page.locator('dl-diagram').all()) {
    await diagram.scrollIntoViewIfNeeded();
    await expect.poll(() => painted(page)).toBeGreaterThanOrEqual(seen);
    seen = await painted(page);
  }
  await expect.poll(() => painted(page)).toBe(COUNT);
  await expect.poll(() => upgraded(page)).toBe(COUNT);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(height);
  // Each drawing's box is exactly its build-time size, painted or not.
  const mismatched = await page.locator('svg.dl-diagram-svg').evaluateAll(
    (svgs) =>
      svgs.filter((svg) => {
        const box = svg.getBoundingClientRect();
        return (
          Math.abs(box.width - Number(svg.getAttribute('width'))) > 0.5 ||
          Math.abs(box.height - Number(svg.getAttribute('height'))) > 0.5
        );
      }).length,
  );
  expect(mismatched).toBe(0);
});

test('every diagram is drawn, whole, when printed (FR-59, FR-92)', async ({ page, guard }) => {
  void guard;
  await open(page);
  // A narrow window, so the wide diagrams are wider than the page on screen.
  await page.setViewportSize({ width: 480, height: 800 });
  await page.emulateMedia({ media: 'print' });
  const svgs = page.locator('svg.dl-diagram-svg');
  const states = await svgs.evaluateAll((all) =>
    all.map((svg) => ({
      visibility: getComputedStyle(svg).contentVisibility,
      fits: svg.getBoundingClientRect().width <= (svg.parentElement?.clientWidth ?? 0) + 0.5,
    })),
  );
  expect(states).toHaveLength(COUNT);
  // The wide ones really are wider than the page on screen, so this checks the scaling.
  await page.emulateMedia({ media: 'screen' });
  expect(
    await svgs.evaluateAll(
      (all) =>
        all.filter((svg) => {
          const group = svg.parentElement;
          return group !== null && group.scrollWidth > group.clientWidth + 1;
        }).length,
    ),
  ).toBeGreaterThanOrEqual(COUNT / 2);
  expect(states.filter((s) => s.visibility !== 'visible' || !s.fits)).toEqual([]);
});
