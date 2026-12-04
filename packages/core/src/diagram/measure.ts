/**
 * Text width at build time (WBS 5.2.1, ADR 003): diagram labels are measured from the UI face's
 * advance widths (`font-metrics.ts`), so layout needs no browser and is deterministic
 * (NFR-09). Kerning is ignored, which errs on the wide side. Engines that draw hinted text
 * (Chromium on Linux) round each glyph's advance and draw 2 to 3.5 % wider; the 12 px label padding
 * absorbs up to 5 % of the widest one-line label (240 px), and 5.2.3 wraps long labels (D-085). A character the subset lacks is
 * drawn from a system font whose width is unknown, so it is counted as a full em: symbols such
 * as `↔` are about that wide, and a label may be loose but never overflows.
 */
import { ADVANCES_400, ADVANCES_600, UNITS_PER_EM } from './font-metrics.js';

export type Weight = 400 | 600;

const tables = new Map<Weight, Map<number, number>>();

function table(weight: Weight): Map<number, number> {
  let map = tables.get(weight);
  if (!map) {
    map = new Map();
    for (const run of (weight === 400 ? ADVANCES_400 : ADVANCES_600).split(';')) {
      const [start, advances] = run.split(':') as [string, string];
      let cp = parseInt(start, 16);
      for (const adv of advances.split(',')) map.set(cp++, Number(adv));
    }
    tables.set(weight, map);
  }
  return map;
}

/** Width of `text` in CSS pixels, set in the UI face at `size` px. */
export function textWidth(text: string, size: number, weight: Weight = 400): number {
  const advances = table(weight);
  let units = 0;
  for (const ch of text) units += advances.get(ch.codePointAt(0) as number) ?? UNITS_PER_EM;
  return (units / UNITS_PER_EM) * size;
}
