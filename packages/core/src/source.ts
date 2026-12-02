/**
 * Source text utilities: line splitting with exact offsets, positions and spans.
 * Positions are 1-based line and column, 0-based UTF-16 offset (ast.ts SourcePos).
 */
import type { SourcePos, SourceSpan } from './ast.js';

export interface Line {
  /** 1-based line number. */
  readonly number: number;
  /** The line's text without its terminator. */
  readonly text: string;
  /** Offset of the first character. */
  readonly start: number;
  /** Offset just after the text (before the terminator). */
  readonly end: number;
  /** Offset of the next line's first character (after the terminator). */
  readonly next: number;
}

/** Splits on \n, \r\n and \r, keeping exact offsets. A trailing terminator adds no empty line. */
export function splitLines(source: string): Line[] {
  const lines: Line[] = [];
  let start = 0;
  let number = 1;
  while (start < source.length) {
    let end = start;
    while (end < source.length && source[end] !== '\n' && source[end] !== '\r') end++;
    let next = end;
    if (source[end] === '\r') next = source[end + 1] === '\n' ? end + 2 : end + 1;
    else if (source[end] === '\n') next = end + 1;
    lines.push({ number, text: source.slice(start, end), start, end, next });
    start = next;
    number++;
  }
  return lines;
}

/** Position of the character at 0-based `index` within `line`. */
export function posIn(line: Line, index: number): SourcePos {
  return { line: line.number, column: index + 1, offset: line.start + index };
}

/** Position just after `line`, including its terminator. */
export function posAfter(line: Line): SourcePos {
  return line.next > line.end
    ? { line: line.number + 1, column: 1, offset: line.next }
    : { line: line.number, column: line.end - line.start + 1, offset: line.next };
}

/** Span of whole lines `first`..`last`, terminators included. */
export function lineSpan(first: Line, last: Line): SourceSpan {
  return { start: posIn(first, 0), end: posAfter(last) };
}

/** Span of characters [from, to) within one line. */
export function charSpan(line: Line, from: number, to: number): SourceSpan {
  return { start: posIn(line, from), end: posIn(line, to) };
}

/** Number of leading spaces (tabs are not counted: CommonMark treats a tab as 4 columns). */
export function leadingSpaces(text: string): number {
  let n = 0;
  while (text[n] === ' ') n++;
  return n;
}
