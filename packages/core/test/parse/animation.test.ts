import { readFileSync } from 'node:fs';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { AnimationBlock, PageBlock, StepItem } from '../../src/ast.js';
import { parseAnimation } from '../../src/parse/animation.js';
import { parse } from '../../src/parse/document.js';
import { scan, type FenceNode } from '../../src/scan.js';

const animation = (body: string[], info = 'for=cpu') => {
  const source = ['```animation' + (info ? ' ' + info : ''), ...body, '```', ''].join('\n');
  const fence = scan(source).children[0] as FenceNode;
  return { source, ...parseAnimation(fence, 0) };
};
const item = (i: StepItem): string => {
  switch (i.kind) {
    case 'transfer':
    case 'signal': {
      const what = i.what ? `"${i.what.text}": ` : '';
      const via = i.via.length ? ` via ${i.via.map((v) => v.text).join(', ')}` : '';
      return `${what}${i.from.text} ${i.kind === 'signal' ? '~>' : '->'} ${i.to.text}${via}`;
    }
    case 'set':
      return `set ${i.assignment.target.text} = ${i.assignment.value.text}`;
    case 'clear':
    case 'highlight':
      return `${i.kind} ${i.target.text}`;
    case 'caption':
      return `caption "${i.text}"`;
  }
};
const steps = (a: AnimationBlock) => a.steps.map((s) => [s.number, s.items.map(item)]);
const starts = (a: AnimationBlock) => a.start.map((s) => `${s.target.text} = ${s.value.text}`);
const codes = (r: { diagnostics: readonly { code: string }[] }) => r.diagnostics.map((d) => d.code);

describe('animation: reference sample (FR-60)', () => {
  const doc = parse(readFileSync(new URL('../../../../demo/fixtures/aqa-7517.md', import.meta.url), 'utf8'));
  const a = (doc.blocks[3] as PageBlock).children[3] as AnimationBlock;

  it('parses the start state and four steps', () => {
    expect(a.target).toBe('cpu');
    expect(starts(a)).toEqual(['PC = 0']);
    expect(steps(a)).toEqual([
      [1, ['PC -> MAR']],
      [2, ['MAR -> Main Memory', '"read": CU -> Main Memory']],
      [3, ['"inst": Main Memory -> MDR']],
      [4, ['MDR -> CIR']],
    ]);
    expect([a.durationMs, a.holdMs]).toEqual([900, 300]);
    expect(doc.diagnostics).toEqual([]);
  });
});

describe('animation: lines (grammar §1)', () => {
  it('continues a step on indented lines, and merges several start lines', () => {
    const r = animation([
      'start: PC = 0, MAR = "addr 5"',
      'start: ACC = 0x1F',
      '1: PC -> MAR',
      '   "read": CU ~> Main Memory  # signal',
      '',
      '2: MDR -> CIR',
    ]);
    expect(starts(r.block)).toEqual(['PC = 0', 'MAR = addr 5', 'ACC = 0x1F']);
    expect(steps(r.block)).toEqual([
      [1, ['PC -> MAR', '"read": CU ~> Main Memory']],
      [2, ['MDR -> CIR']],
    ]);
    expect(r.block.steps[0]?.span.end.line).toBe(5);
    expect(codes(r)).toEqual([]);
  });

  it('reads every item kind, keywords in any case, and `via` lists', () => {
    const r = animation([
      '1: caption "Fetch"; SET MAR = 5; clear PC; Highlight ALU; Client -> Server via Router B, Router C;',
    ]);
    expect(steps(r.block)).toEqual([
      [
        1,
        [
          'caption "Fetch"',
          'set MAR = 5',
          'clear PC',
          'highlight ALU',
          'Client -> Server via Router B, Router C',
        ],
      ],
    ]);
  });

  it('treats an item with an arrow as a movement, even if an element is called `set`', () => {
    expect(steps(animation(['1: set -> MAR']).block)).toEqual([[1, ['set -> MAR']]]);
  });

  it('keeps quoted values with spaces and bare values with symbols', () => {
    const r = animation(['1: set ACC = "LOAD 5"; set PC = -1; set X = a<b']);
    expect(steps(r.block)).toEqual([[1, ['set ACC = LOAD 5', 'set PC = -1', 'set X = a<b']]]);
  });
});

describe('animation: meaning (grammar §2)', () => {
  it('accepts `<-` as a reversed transfer (DL0504)', () => {
    const r = animation(['1: MAR <- PC']);
    expect(steps(r.block)).toEqual([[1, ['PC -> MAR']]]);
    expect(r.diagnostics.map((d) => [d.code, d.message])).toEqual([
      ['DL0504', 'write transfers left to right; read as `PC -> MAR`'],
    ]);
  });

  it('warns about a missing step (DL0505) and runs steps in written order', () => {
    const r = animation(['1: PC -> MAR', '3: MDR -> CIR', '6: A -> B']);
    expect(r.block.steps.map((s) => s.number)).toEqual([1, 3, 6]);
    expect(r.diagnostics.map((d) => d.message)).toEqual(['step 2 is missing', 'steps 4 to 5 are missing']);
  });

  it('warns about repeated or decreasing numbers (DL0506)', () => {
    const r = animation(['1: A -> B', '2: B -> C', '2: C -> D', '1: D -> E', '3: E -> F']);
    expect(codes(r)).toEqual(['DL0506', 'DL0506']);
    expect(r.block.steps).toHaveLength(5);
  });

  it('keeps the first caption of a step (DL0507)', () => {
    const r = animation(['1: caption "One"; caption "Two"']);
    expect(steps(r.block)).toEqual([[1, ['caption "One"']]]);
    expect(codes(r)).toEqual(['DL0507']);
  });

  it('reports an empty step as a pause (DL0508)', () => {
    const r = animation(['1: A -> B', '2:', '3: B -> A']);
    expect(steps(r.block)[1]).toEqual([2, []]);
    expect(codes(r)).toEqual(['DL0508']);
  });

  it('applies a late `start:` to the start state (DL0509)', () => {
    const r = animation(['1: A -> B', 'start: A = 1']);
    expect(starts(r.block)).toEqual(['A = 1']);
    expect(codes(r)).toEqual(['DL0509']);
  });

  it('shows a computed value as its text (DL0510, FR-72)', () => {
    const r = animation(['1: set PC = { PC + 1 }']);
    const set = r.block.steps[0]?.items[0];
    expect(set?.kind === 'set' && set.assignment.value).toEqual(
      expect.objectContaining({ kind: 'label', text: 'PC + 1', reservedExpression: true }),
    );
    expect(codes(r)).toEqual(['DL0510']);
  });

  it('treats a continuation before any step as step 1 (DL0512)', () => {
    const r = animation(['  A -> B', '2: B -> C']);
    expect(steps(r.block)).toEqual([
      [1, ['A -> B']],
      [2, ['B -> C']],
    ]);
    expect(codes(r)).toEqual(['DL0512']);
  });

  it('parses the bubble-sort swap', () => {
    const r = animation(['start: A = 7, B = 3', '1: caption "7 > 3, so swap"; A -> B; B -> A']);
    expect(steps(r.block)).toEqual([[1, ['caption "7 > 3, so swap"', 'A -> B', 'B -> A']]]);
    expect(codes(r)).toEqual([]);
  });
});

describe('animation: attributes (grammar §2.7)', () => {
  it('reads for, name, duration and hold', () => {
    const r = animation(['1: A -> B'], 'for=cpu name="Fetch cycle" duration=1.2s hold=0ms');
    expect(r.block).toEqual(
      expect.objectContaining({ target: 'cpu', name: 'Fetch cycle', durationMs: 1200, holdMs: 0 }),
    );
  });

  it('rejects out-of-range timings (DL0102), keeping defaults', () => {
    const r = animation(['1: A -> B'], 'for=cpu duration=50ms hold=6s');
    expect([r.block.durationMs, r.block.holdMs]).toEqual([900, 300]);
    expect(codes(r)).toEqual(['DL0102', 'DL0102']);
  });

  it('renders as source without `for=` (DL0501)', () => {
    const doc = parse('```animation\n1: A -> B\n```\n');
    expect(doc.blocks[0]).toEqual(
      expect.objectContaining({ type: 'source-fallback', reason: 'DL0501', language: 'animation' }),
    );
    expect(doc.diagnostics.map((d) => d.code)).toEqual(['DL0501']);
  });
});

describe('animation: errors drop only the broken item or line (FR-18)', () => {
  it.each([
    [
      'then PC -> MAR',
      'line not understood: expected `start:`, a step such as `1: PC -> MAR`, or an indented continuation',
    ],
    ['1: PC MAR', 'not understood: expected `->` (transfer) or `~>` (signal)'],
    ['1: PC <-> MAR', 'not understood: expected `->` (transfer) or `~>` (signal)'],
    ['1: PC -> ', 'not understood: expected an element name'],
    ['1: PC -> MAR via', 'not understood: expected an element name after `via`'],
    ['1: caption Fetch', 'not understood: expected the caption in quotes, e.g. `caption "Fetch"`'],
    ['1: set PC 5', 'not understood: expected `=` and a value'],
    ['1: set PC = { PC + 1', 'not understood: expected `}` to close the computed value'],
    ['1: PC -> MAR MDR -> CIR', 'not understood: expected `;` between items'],
    ['1: "label: A -> B', 'not understood: unterminated quoted name'],
    ['start: PC 0', 'not understood: expected `=` and a value'],
  ])('%s → DL0511', (line, message) => {
    const r = animation([line, '9: Z -> Y']);
    expect(r.diagnostics.filter((d) => d.code === 'DL0511').map((d) => d.message)).toEqual([message]);
    expect(r.block.steps.at(-1)?.items.map(item)).toEqual(['Z -> Y']);
  });

  it('keeps the good items of a step with a broken one', () => {
    const r = animation(['1: A -> B; C D; E -> F']);
    expect(steps(r.block)).toEqual([[1, ['A -> B', 'E -> F']]]);
    expect(codes(r)).toEqual(['DL0511']);
  });

  it('never throws on arbitrary lines, and every span stays in the source', () => {
    const piece = fc.constantFrom(
      '1:',
      '2:',
      ' ',
      'start:',
      'A',
      'Main Memory',
      '"x"',
      '"q',
      ':',
      ';',
      ',',
      '=',
      '->',
      '<-',
      '~>',
      '<->',
      'via',
      'set',
      'clear',
      'highlight',
      'caption',
      '{',
      '}',
      '[',
      ']',
      '0',
      '#',
    );
    fc.assert(
      fc.property(
        fc.array(
          fc.array(piece, { maxLength: 10 }).map((p) => p.join(' ')),
          { maxLength: 12 },
        ),
        (lines) => {
          const r = animation(lines);
          for (const d of r.diagnostics) {
            expect(d.span.start.offset).toBeGreaterThanOrEqual(0);
            expect(d.span.end.offset).toBeLessThanOrEqual(r.source.length);
          }
        },
      ),
      { numRuns: 3000 },
    );
  });
});

describe('animation: recovery keeps later items', () => {
  it.each(['1: A -> B; caption x; E -> F', '1: A -> B; M[x] -> N; E -> F', '1: A -> B; M[1 -> N; E -> F'])(
    '%s',
    (line) => {
      const r = animation([line]);
      expect(steps(r.block)).toEqual([[1, ['A -> B', 'E -> F']]]);
      expect(codes(r)).toEqual(['DL0511']);
    },
  );
});
