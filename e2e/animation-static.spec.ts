/**
 * Animated diagrams without JavaScript and on paper (WBS 6.3.1; FR-92; FR-93; A1-21): the static
 * SVG in its start state, then a numbered list of the steps, each with the value that moves and
 * the state the step leaves. Printing hides the controls and goes back to the start state.
 */
import type { Page } from '@playwright/test';
import { pdfText, squash } from './support/pdf-text.js';
import { expect, test } from './support/harness.js';

const SWAP = '#g-animation-state';
const SWAP_STEPS = [
  '3 moves R1 → R2; 8 moves R2 → R1. After: R1 = 8, R2 = 3.',
  '8 moves R1 → Temp; 3 moves R2 → Temp. After: Temp = 8.',
  'check is signalled R1 → Temp; R2 set to 0; 8 moves R1 → R2; Temp highlighted. After: R2 = 0.',
  'Temp cleared. After: Temp empty.',
  '? moves Temp → R1',
];

const badges = (page: Page): Promise<Record<string, string>> =>
  page.evaluate((sel) => {
    const gs = [...document.querySelectorAll(`${sel} .dl-badge`)];
    return Object.fromEntries(
      gs.map((g) => [g.getAttribute('data-badge') ?? '', g.querySelector('text')?.textContent ?? '']),
    );
  }, SWAP);

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('a diagram shows its start state, then its steps with values and results (FR-93)', async ({
    page,
    guard,
  }) => {
    void guard;
    await page.goto('/demo/index.html');
    await expect(page.locator(`${SWAP} .dl-diagram-svg`)).toBeVisible();
    expect(await badges(page)).toEqual({ r1: '3', r2: '8' });
    await expect(page.locator(`${SWAP} .dl-animation-name`)).toHaveText('Swap and conflicts');
    await expect(page.locator(`${SWAP} .dl-start`)).toBeVisible();
    await expect(page.locator(`${SWAP} .dl-steps > li`)).toHaveText(SWAP_STEPS);
    await expect(page.locator(`${SWAP} .dl-controls`)).toHaveCount(0);
  });

  test('the reference sample shows the value that moves in each step (A1-21)', async ({ page, guard }) => {
    void guard;
    await page.goto('/demo/index.html');
    // Card pages show as sections without JavaScript.
    await expect(page.locator('#g-aqa-7517 .dl-steps > li')).toHaveText([
      '0 moves PC → MAR. After: MAR = 0.',
      '0 moves MAR → Main Memory; read moves CU → Main Memory. After: Main Memory = 0.',
      'inst moves Main Memory → MDR. After: MDR = inst.',
      'inst moves MDR → CIR. After: CIR = inst.',
    ]);
  });
});

test('printing goes back to the start state and shows the step list, not the controls (FR-92)', async ({
  page,
  guard,
}) => {
  void guard;
  await page.goto('/demo/index.html');
  await page.locator(`${SWAP} dl-diagram`).scrollIntoViewIfNeeded();
  const group = page.locator(SWAP).getByRole('group', { name: 'Swap and conflicts' });
  await group.getByRole('button', { name: 'Next step' }).click();
  await page.evaluate(() => document.getAnimations().forEach((a) => a.finish()));
  await expect(group.locator('.dl-step-count')).toHaveText('Step 1 of 5');
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await page.emulateMedia({ media: 'print' });
  expect(await badges(page)).toEqual({ r1: '3', r2: '8' });
  await expect(page.locator(`${SWAP} .dl-arrived, ${SWAP} .dl-token`)).toHaveCount(0);
  await expect(page.locator(`${SWAP} .dl-controls`)).toBeHidden();
  await expect(page.locator(`${SWAP} .dl-steps > li`)).toHaveText(SWAP_STEPS);
  await expect(page.locator(`${SWAP} .dl-steps`)).toBeVisible();
});

test('a PDF holds the diagram steps with their values (FR-92)', async ({ page, guard, browserName }) => {
  void guard;
  test.skip(browserName !== 'chromium', 'page.pdf() is Chromium-only');
  await page.goto('/demo/index.html');
  const text = squash(pdfText(await page.pdf({ format: 'A4' })));
  for (const step of SWAP_STEPS.slice(0, 2)) expect(text).toContain(squash(step));
  expect(text).toContain(squash('0 moves PC → MAR. After: MAR = 0.'));
});
