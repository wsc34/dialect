/**
 * Diagram SVG (WBS 5.3.1, FR-52, FR-56, FR-58, D-088): drawn in the start state in every engine,
 * accessible in both themes, CSP-clean (the guard fails on any violation), long labels inside
 * their boxes, and a wide diagram that scrolls inside a group that is a tab stop only while it
 * overflows.
 */
import { expect, expectAccessible, test } from './support/harness.js';

const BUS = '#g-bus-layout';

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the reference diagram is drawn in its card, in the start state (${colorScheme})`, async ({
    page,
    guard,
  }) => {
    void guard;
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.goto('/demo/index.html');
    const tree = page.locator('#g-aqa-7517 dl-tree');
    await tree.scrollIntoViewIfNeeded();
    await tree.locator('.dl-has-page .dl-label').first().click();
    const card = page.getByRole('dialog');
    const img = card.getByRole('img', { name: 'Diagram of CPU and Main Memory' });
    await expect(img).toBeVisible();
    // FR-56: the start state shows a badge "0" on PC only.
    await expect(card.locator('.dl-badge')).toHaveCount(1);
    await expect(card.locator('.dl-badge[data-badge="pc"] text')).toHaveText('0');
    await expect(card.locator('[style]')).toHaveCount(0);
    await expectAccessible(page, 'dialog.dl-card');
  });
}

test('every label line stays inside its box as drawn (FR-58)', async ({ page, guard }) => {
  void guard;
  await page.goto('/demo/index.html');
  await page.evaluate(() => document.fonts.ready);
  for (const section of ['#g-diagram-edge-cases', BUS, '#g-long-page', '#g-network', '#g-pipeline']) {
    const outside = await page.locator(`${section} .dl-diagram-svg`).evaluateAll((svgs) =>
      svgs.flatMap((svg) =>
        [...svg.querySelectorAll('.dl-element, .dl-container')].flatMap((g) => {
          const box = g.querySelector('rect')?.getBBox();
          if (!box) return [];
          return [...g.querySelectorAll('text')].flatMap((t) => {
            const b = (t as SVGTextElement).getBBox();
            const fits =
              b.x >= box.x - 0.5 &&
              b.y >= box.y - 0.5 &&
              b.x + b.width <= box.x + box.width + 0.5 &&
              b.y + b.height <= box.y + box.height + 0.5;
            return fits ? [] : [`${g.getAttribute('data-element')}: ${t.textContent}`];
          });
        }),
      ),
    );
    expect(outside, section).toEqual([]);
  }
});

test('a wide diagram scrolls in a group that is a tab stop only while it overflows', async ({
  page,
  guard,
}) => {
  void guard;
  await page.goto('/demo/index.html');
  const groups = page.locator('.dl-diagram-scroll');
  await groups.first().scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      groups.evaluateAll((els) =>
        els.every((el) => el.scrollWidth > el.clientWidth + 1 === el.hasAttribute('tabindex')),
      ),
    )
    .toBe(true);
  const wide = page.locator(`${BUS} .dl-diagram-scroll`);
  await expect(wide).toHaveAttribute('tabindex', '0');
  await expect(wide).toHaveAccessibleName('A processor with eight registers, memory and I/O');
  await wide.focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => wide.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  await expectAccessible(page, BUS);
});

// The screen-reader text of the reference diagram (FR-55 acceptance): its name and description as
// each engine computes them. No accessibility checker runs after this in the same page (D-088).
test('the reference diagram reads as a named image with a description (FR-55)', async ({ page, guard }) => {
  void guard;
  await page.goto('/demo/index.html');
  const tree = page.locator('#g-aqa-7517 dl-tree');
  await tree.scrollIntoViewIfNeeded();
  await tree.locator('.dl-has-page .dl-label').first().click();
  const img = page.getByRole('dialog').getByRole('img', { name: 'Diagram of CPU and Main Memory' });
  await expect(img).toHaveAccessibleDescription(
    'Elements: CPU, containing CU, PC (value 0), MAR, MDR and CIR; Main Memory. Connections: wire from PC to MAR; wire from MDR to CIR; address bus from MAR to Main Memory; data bus between MDR and Main Memory; control bus between CU and Main Memory.',
  );
  // Read once, as the description: the text itself is hidden from browse mode.
  await expect(page.getByRole('dialog').locator('.dl-diagram-text')).toHaveAttribute('aria-hidden', 'true');
});

// The flow template (WBS 5.4.1, FR-53): drawn, named, accessible in both themes.
for (const colorScheme of ['light', 'dark'] as const) {
  test(`flow diagrams are drawn and accessible (${colorScheme})`, async ({ page, guard }) => {
    void guard;
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.goto('/demo/index.html');
    for (const [section, name] of [
      ['#g-network', 'Client and server joined by three routers'],
      ['#g-pipeline', 'Stages of compilation, from source code to object code'],
    ] as const) {
      const figure = page.locator(`${section} dl-diagram`);
      await figure.scrollIntoViewIfNeeded();
      await expect(figure.getByRole('img', { name })).toBeVisible();
      await expect(figure.locator('.dl-wire')).not.toHaveCount(0);
      await expectAccessible(page, section);
    }
  });
}
