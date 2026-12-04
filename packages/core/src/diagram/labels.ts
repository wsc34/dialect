/**
 * Label fitting (WBS 5.2.3, FR-58, D-087). A label wraps at spaces onto at most `maxLines`
 * lines of at most `maxWidth`; a word wider than a line is broken between characters. Whatever
 * still does not fit is cut, and the last line ends in "…". The full text is kept by the caller
 * as the accessible name and tooltip.
 *
 * With `--system-fonts` the face is unknown, so widths come from the same table with a 15 %
 * margin (ADR 003, D-077).
 */
import { textWidth, type Weight } from './measure.js';

export const SYSTEM_FONT_MARGIN = 1.15;
const ELLIPSIS = '…';

export interface Measure {
  readonly size: number;
  readonly weight: Weight;
  /** Measure for an unknown system face. */
  readonly systemFonts?: boolean;
}

export interface FittedLabel {
  readonly lines: readonly string[];
  /** Width of the widest line. */
  readonly width: number;
  /** Some of the text did not fit. */
  readonly truncated: boolean;
}

export function measure(text: string, m: Measure): number {
  const w = textWidth(text, m.size, m.weight);
  return m.systemFonts ? w * SYSTEM_FONT_MARGIN : w;
}

/** Breaks `word` into pieces no wider than `maxWidth` (at least one character each). */
function pieces(word: string, maxWidth: number, m: Measure): string[] {
  const out: string[] = [];
  let cur = '';
  for (const ch of word) {
    if (cur && measure(cur + ch, m) > maxWidth) {
      out.push(cur);
      cur = ch;
    } else {
      cur += ch;
    }
  }
  if (cur) out.push(cur);
  return out;
}

/** `text` cut so that it and an ellipsis fit `maxWidth`. */
function cut(text: string, maxWidth: number, m: Measure): string {
  const chars = [...text.trimEnd()];
  while (chars.length > 0 && measure(chars.join('').trimEnd() + ELLIPSIS, m) > maxWidth) chars.pop();
  return chars.join('').trimEnd() + ELLIPSIS;
}

export function fitLabel(text: string, maxWidth: number, maxLines: number, m: Measure): FittedLabel {
  const words = text
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((w) => pieces(w, maxWidth, m));
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && measure(next, m) > maxWidth) {
      lines.push(cur);
      cur = w;
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  let truncated = false;
  if (lines.length > maxLines) {
    truncated = true;
    const rest = lines.slice(maxLines - 1).join(' ');
    lines.splice(maxLines - 1, lines.length, cut(rest, maxWidth, m));
  }
  return { lines, width: Math.max(0, ...lines.map((l) => measure(l, m))), truncated };
}
