import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { link } from '../../src/link.js';
import { parse } from '../../src/parse/document.js';

const fixture = (name: string) =>
  parse(readFileSync(new URL(`../../../../demo/fixtures/${name}`, import.meta.url), 'utf8'));
const md = (...lines: string[]) => lines.join('\n') + '\n';

describe('link: duplicate page titles (FR-12, D-010)', () => {
  const result = link(fixture('duplicate-pages.md'));

  it('gives one error naming both lines, and keeps the first page as the card', () => {
    expect(
      result.diagnostics.map((d) => [
        d.code,
        d.severity,
        d.message,
        d.span.start.line,
        d.related?.[0]?.start.line,
      ]),
    ).toEqual([
      ['DL0302', 'error', 'duplicate page title `4.5.1 Number systems` (first defined at line 10)', 14, 10],
    ]);
    expect(result.pages.map((p) => p.presentation)).toEqual(['card', 'duplicate']);
  });

  it('treats duplicates as one namespace across nesting levels', () => {
    const r = link(parse(md('::::page A', ':::page a', ':::', '::::')));
    expect(r.diagnostics.map((d) => d.code)).toEqual(['DL0302', 'DL0303']);
  });
});

describe('link: orphan pages (FR-13, D-012, D-013)', () => {
  it('warns with the nearest node title as a suggestion', () => {
    const result = link(fixture('orphan-page.md'));
    expect(result.diagnostics.map((d) => [d.code, d.severity, d.message, d.suggestion])).toEqual([
      [
        'DL0303',
        'warning',
        'no tree node titled `4.6 Fundementals of computer systems`',
        'did you mean `4.6 Fundamentals of computer systems`?',
      ],
    ]);
    expect(result.pages.map((p) => p.presentation)).toEqual(['orphan']);
  });

  it('offers no suggestion when nothing is close, and never links fuzzily', () => {
    const r = link(parse(md('```tree', 'R', '- Registers', '```', ':::page Networking', ':::')));
    expect(r.diagnostics[0]?.suggestion).toBe(
      'add a tree node with the same title to open it as a card; until then it is shown inline',
    );
    expect(r.nodeTargets).toEqual({});
  });

  it('reports no page problems for the reference sample and the nested-pages sample', () => {
    // The reference sample's only diagnostic is its animation's DL0606 (FR-64).
    expect(link(fixture('aqa-7517.md')).diagnostics.map((d) => d.code)).toEqual(['DL0606']);
    expect(link(fixture('nested-pages.md')).diagnostics).toEqual([]);
  });
});
