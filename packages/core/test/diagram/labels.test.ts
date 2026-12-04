/**
 * Label fitting (WBS 5.2.3, FR-58, D-087): wrap at spaces, break a word only when it is wider
 * than a line, cut what is left with "…", and measure 15 % wider for system fonts (D-077).
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { fitLabel, measure, SYSTEM_FONT_MARGIN, type Measure } from '../../src/diagram/labels.js';
import { textWidth } from '../../src/diagram/measure.js';

const M: Measure = { size: 13, weight: 400 };

describe('fitLabel', () => {
  it('keeps a short label on one line', () => {
    expect(fitLabel('Main Memory', 136, 2, M)).toEqual({
      lines: ['Main Memory'],
      width: textWidth('Main Memory', 13),
      truncated: false,
    });
  });

  it('wraps at spaces', () => {
    const f = fitLabel('Arithmetic and logic unit', 136, 2, M);
    expect(f.lines).toEqual(['Arithmetic and logic', 'unit']);
    expect(f.truncated).toBe(false);
  });

  it('cuts what does not fit on the last line, with an ellipsis', () => {
    const f = fitLabel('Central processing unit with two cores and a shared level two cache', 136, 2, M);
    expect(f.lines).toHaveLength(2);
    expect(f.lines[1]).toMatch(/…$/);
    expect(f.truncated).toBe(true);
  });

  it('breaks a word wider than a line between characters', () => {
    const f = fitLabel('Supercalifragilisticexpialidocious', 100, 3, M);
    expect(f.lines.length).toBeGreaterThan(1);
    expect(f.lines.join('')).toBe('Supercalifragilisticexpialidocious');
  });

  it('measures 15 % wider for system fonts', () => {
    expect(measure('Control Unit', { ...M, systemFonts: true })).toBeCloseTo(
      textWidth('Control Unit', 13) * SYSTEM_FONT_MARGIN,
    );
    // So a label that just fits the bundled face wraps with system fonts.
    const just = textWidth('Level 1 instruction', 13) * 1.05;
    expect(fitLabel('Level 1 instruction', just, 2, M).lines).toHaveLength(1);
    expect(fitLabel('Level 1 instruction', just, 2, { ...M, systemFonts: true }).lines).toHaveLength(2);
  });

  it('always fits, and loses text only when it says so (property)', () => {
    const word = fc.stringMatching(/^[A-Za-z0-9/]{1,24}$/);
    fc.assert(
      fc.property(
        fc.array(word, { minLength: 1, maxLength: 12 }),
        fc.integer({ min: 40, max: 300 }),
        fc.integer({ min: 1, max: 3 }),
        fc.boolean(),
        (words, maxWidth, maxLines, systemFonts) => {
          const m = { ...M, systemFonts };
          const f = fitLabel(words.join(' '), maxWidth, maxLines, m);
          expect(f.lines.length).toBeLessThanOrEqual(maxLines);
          for (const line of f.lines) expect(measure(line, m)).toBeLessThanOrEqual(maxWidth + 1e-9);
          if (!f.truncated) expect(f.lines.join('').replace(/ /g, '')).toBe(words.join(''));
          else expect(f.lines.at(-1)).toMatch(/…$/);
        },
      ),
      { numRuns: 500 },
    );
  });
});
