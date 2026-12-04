/**
 * Build-time text measurement (WBS 5.2.1, ADR 003, D-085): the advance-width table matches what
 * each engine draws with the bundled UI face. Engines that hint text (Chromium on Linux) draw up
 * to about 2 % wider, so the table may be at most 3 % narrower than what is drawn; the label
 * padding absorbs that. It stays close the other way too, or boxes would look loose.
 */
import { textWidth, type Weight } from '../packages/core/src/diagram/measure.js';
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

test('build-time label widths match each engine within 4 % wider or 3 % narrower', async ({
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
      expect(built * 1.03, `${label} at ${weight}`).toBeGreaterThanOrEqual(real);
      // Characters outside the subset use a generous estimate; skip the closeness check there.
      if (!/[↔]/.test(label)) expect(built / real, `${label} at ${weight}`).toBeLessThan(1.04);
    });
  }
});
