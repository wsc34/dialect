/**
 * Build-time text measurement (WBS 5.2.1, ADR 003, D-085): the advance-width table matches what
 * each engine draws with the bundled UI face. Engines that hint text (Chromium on Linux) round each
 * glyph's advance to whole pixels, so a label can be drawn a few pixels wider ("Control Unit" at
 * 600: 72.6 px measured, 77 px drawn). A centred component label may overshoot by half the 12 px
 * label padding, keeping 3 px each side; a left-aligned container label by the whole right
 * padding (D-085; `e2e/diagram.spec.ts` checks
 * drawn labels inside their boxes). It stays close the other way too, or boxes would look loose.
 */
import { textWidth, type Weight } from '../packages/core/src/diagram/measure.js';
import { PLACE } from '../packages/core/src/diagram/place.js';
import { expect, test } from './support/harness.js';

const LABELS = [
  'CPU',
  'Main Memory',
  'Control Unit',
  'Arithmetic and logic unit',
  'Level 1 instruction cache',
  'Central processing unit with two cores',
  'I/O Controller',
  'MAR',
  'WWW mmm iii lll 0123456789',
  'Router A ↔ “quoted” — €12.50',
];

test('build-time label widths match each engine: at most 4 % wider, and narrower by less than half the label padding', async ({
  page,
  guard,
}) => {
  void guard;
  await page.goto('/demo/index.html');
  for (const weight of [400, 600] as Weight[]) {
    const drawn = await page.evaluate(
      async ({ labels, weight }) => {
        const font = `${weight} 13px "Dialect Sans"`;
        await document.fonts.load(font, labels.join(''));
        const ctx = document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D;
        ctx.font = font;
        return labels.map((l) => ctx.measureText(l).width);
      },
      { labels: LABELS, weight },
    );
    LABELS.forEach((label, i) => {
      const built = textWidth(label, 13, weight);
      const real = drawn[i] as number;
      // Component labels (wrapped at 136 px) are centred, so an overshoot is split between both
      // sides: half the padding. Longer ones are one-line container labels, left-aligned, which
      // may use the whole right padding.
      const allowed = built <= PLACE.maxLabel ? PLACE.labelPad / 2 : PLACE.labelPad;
      console.log(`${label} at ${weight}: built ${built.toFixed(2)}, drawn ${real.toFixed(2)}`);
      expect(real - built, `${label} at ${weight}`).toBeLessThanOrEqual(allowed);
      // Characters outside the subset use a generous estimate; skip the closeness check there.
      if (!/[↔]/.test(label)) expect(built / real, `${label} at ${weight}`).toBeLessThan(1.04);
    });
  }
});
