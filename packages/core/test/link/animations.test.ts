import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { link } from '../../src/link.js';
import { parse } from '../../src/parse/document.js';

const md = (...lines: string[]) => lines.join('\n') + '\n';
const run = (source: string) => {
  const doc = parse(source);
  return { doc, result: link(doc) };
};
const summary = (r: ReturnType<typeof link>) => r.diagnostics.map((d) => [d.code, d.message, d.suggestion]);

describe('link: animation binding (FR-14)', () => {
  it('binds the reference sample animation to its diagram', () => {
    const { result } = run(
      readFileSync(new URL('../../../../demo/fixtures/aqa-7517.md', import.meta.url), 'utf8'),
    );
    expect(result.animationTargets).toEqual({ animation0: 'diagram0' });
    // Step 2 sends two values to Main Memory (FR-64): the state rules' one info diagnostic.
    expect(result.diagnostics.map((d) => d.code)).toEqual(['DL0606']);
  });

  it('binds across the document, before or after the diagram, and inside pages', () => {
    const { result } = run(
      md(
        '```animation for=d',
        '1: A -> B',
        '```',
        ':::page P',
        '```diagram id=d',
        'box A',
        'box B',
        'wire A -> B',
        '```',
        ':::',
      ),
    );
    expect(result.animationTargets).toEqual({ animation0: 'diagram0' });
  });

  it('runs the edge-case fixture: duplicate id, unknown id, unknown element', () => {
    const { result } = run(
      readFileSync(new URL('../../../../demo/fixtures/animation-binding.md', import.meta.url), 'utf8'),
    );
    expect(result.diagnostics.map((d) => [d.code, d.severity, d.span.start.line])).toEqual([
      ['DL0412', 'error', 14],
      ['DL0502', 'error', 20],
      ['DL0503', 'error', 29],
    ]);
    expect(summary(result)).toEqual([
      [
        'DL0412',
        'duplicate diagram id `alu` (first at line 5)',
        'give each diagram its own id; animations attach to the first',
      ],
      ['DL0502', 'no diagram with id `alus`', 'did you mean `alu`?'],
      ['DL0503', 'unknown element `Addr`', 'did you mean `Adder`?'],
    ]);
    expect(result.animationTargets).toEqual({ animation1: 'diagram0' });
  });

  it('suggests how to fix a missing id when no diagram has one', () => {
    const { result } = run(md('```diagram', 'box A', '```', '```animation for=x', '1: A -> A', '```'));
    expect(summary(result)).toEqual([
      ['DL0502', 'no diagram with id `x`', 'give the diagram an id, e.g. ```diagram id=cpu'],
    ]);
  });

  it('checks every name: start values, transfers, via, set, clear and highlight', () => {
    const { result } = run(
      md(
        '```diagram id=d',
        'box A',
        'box B',
        'wire A <-> B',
        '```',
        '```animation for=d',
        'start: Q = 1',
        '1: A -> B via R; set S = 1; clear T; highlight U; caption "ok"; "x": A ~> B',
        '```',
      ),
    );
    expect(result.diagnostics.map((d) => d.message)).toEqual([
      'unknown element `Q`',
      'unknown element `R`',
      'unknown element `S`',
      'unknown element `T`',
      'unknown element `U`',
    ]);
  });

  it('matches element names case-insensitively, as diagrams do', () => {
    const { result } = run(
      md(
        '```diagram id=d',
        'box Main Memory',
        'box MAR',
        'wire MAR -> Main Memory',
        '```',
        '```animation for=d',
        'start: MAR = 5',
        '1: mar -> main  memory',
        '```',
      ),
    );
    expect(result.diagnostics).toEqual([]);
  });
});
