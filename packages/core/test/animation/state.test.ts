/**
 * The animation state machine (WBS 6.1.1; FR-63, FR-64; `grammar-animation.md` §2.2–2.5, §3).
 */
import { readFileSync } from 'node:fs';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { AnimationBlock, Block } from '../../src/ast.js';
import { applyStep, EMPTY_TOKEN, runSteps, startState } from '../../src/animation/state.js';
import { parseAnimation } from '../../src/parse/animation.js';
import { parse } from '../../src/parse/document.js';
import { scan, type FenceNode } from '../../src/scan.js';

const animation = (body: string[]): AnimationBlock => {
  const source = ['```animation for=d', ...body, '```', ''].join('\n');
  const block = parseAnimation(scan(source).children[0] as FenceNode, 0).block;
  if (!block) throw new Error('no animation');
  return block;
};
const run = (body: string[], knows?: (key: string) => boolean) => {
  const a = animation(body);
  return runSteps(a.start, a.steps, knows);
};
const codes = (r: { diagnostics: readonly { code: string }[] }) => r.diagnostics.map((d) => d.code);

function animationsIn(blocks: readonly Block[]): AnimationBlock[] {
  return blocks.flatMap((b) =>
    b.type === 'animation' ? [b] : b.type === 'page' ? animationsIn(b.children) : [],
  );
}

describe('state: the reference sample (grammar §3, FR-63, FR-64)', () => {
  const source = readFileSync(new URL('../../../../demo/fixtures/aqa-7517.md', import.meta.url), 'utf8');
  const a = animationsIn(parse(source).blocks)[0] as AnimationBlock;
  const r = runSteps(a.start, a.steps);

  it('gives the state after each step', () => {
    expect(r.start).toEqual({ pc: '0' });
    expect(r.steps.map((s) => s.after)).toEqual([
      { pc: '0', mar: '0' },
      { pc: '0', mar: '0', 'main memory': '0' },
      { pc: '0', mar: '0', 'main memory': '0', mdr: 'inst' },
      { pc: '0', mar: '0', 'main memory': '0', mdr: 'inst', cir: 'inst' },
    ]);
  });

  it('generates the captions', () => {
    expect(r.steps.map((s) => s.caption)).toEqual([
      'Step 1: 0 moves PC → MAR',
      'Step 2: 0 moves MAR → Main Memory; read moves CU → Main Memory',
      'Step 3: inst moves Main Memory → MDR',
      'Step 4: inst moves MDR → CIR',
    ]);
  });

  it('shows both tokens arriving in step 2, and reports one DL0606 (FR-64 acceptance)', () => {
    expect(r.steps[1]?.tokens.map((t) => [t.label, t.from, t.to])).toEqual([
      ['0', 'mar', 'main memory'],
      ['read', 'cu', 'main memory'],
    ]);
    expect(codes(r)).toEqual(['DL0606']);
    expect(r.diagnostics[0]?.message).toBe(
      '2 values arrive at `Main Memory` in step 2; it holds `0` (first listed)',
    );
  });
});

describe('state: transfers (FR-63, D-023)', () => {
  it('copies: the source keeps its value', () => {
    const r = run(['start: A = 5', '1: A -> B']);
    expect(r.steps[0]?.after).toEqual({ a: '5', b: '5' });
  });

  it('carries a quoted label instead of the source value', () => {
    const r = run(['start: A = 5', '1: "x": A -> B']);
    expect(r.steps[0]?.after).toEqual({ a: '5', b: 'x' });
  });

  it('reads the state at the start of the step, so one step swaps (§2.2)', () => {
    const r = run(['start: A = 1, B = 2', '1: A -> B; B -> A']);
    expect(r.steps[0]?.after).toEqual({ a: '2', b: '1' });
  });

  it('chains within a step from the old values, not the new ones', () => {
    const r = run(['start: A = 1', '1: A -> B; B -> C']);
    expect(r.steps[0]?.after).toEqual({ a: '1', b: '1' });
    expect(codes(r)).toEqual(['DL0605']); // B was empty at the start of the step
  });

  it('from an empty source: a "?" token, the destination unchanged, DL0605', () => {
    const r = run(['start: B = 7', '1: A -> B']);
    expect(r.steps[0]?.tokens[0]?.label).toBe(EMPTY_TOKEN);
    expect(r.steps[0]?.after).toEqual({ b: '7' });
    expect(r.steps[0]?.caption).toBe('Step 1: ? moves A → B');
    expect(codes(r)).toEqual(['DL0605']);
  });

  it('holds the first-listed value when several arrive, with DL0606 (D-024)', () => {
    const r = run(['start: A = 1, B = 2', '1: B -> C; A -> C']);
    expect(r.steps[0]?.after['c']).toBe('2');
    expect(r.steps[0]?.tokens).toHaveLength(2);
    expect(codes(r)).toEqual(['DL0606']);
  });
});

describe('state: signals (§2.4, D-050)', () => {
  it('travel but change nothing, and do not compete for a value', () => {
    const r = run(['start: A = 1, M = 9', '1: A -> M; "read": C ~> M']);
    expect(r.steps[0]?.after).toEqual({ a: '1', m: '1' });
    expect(r.steps[0]?.tokens.map((t) => t.kind)).toEqual(['transfer', 'signal']);
    expect(r.steps[0]?.caption).toBe('Step 1: 1 moves A → M; read is signalled C → M');
    expect(codes(r)).toEqual([]);
  });

  it('from an empty source are labelled "?" without a warning', () => {
    const r = run(['1: C ~> M']);
    expect(r.steps[0]?.tokens[0]?.label).toBe(EMPTY_TOKEN);
    expect(codes(r)).toEqual([]);
  });
});

describe('state: actions (§2.5)', () => {
  it('set, clear and highlight, with generated captions', () => {
    const r = run(['start: A = 1', '1: set B = 5; clear A; highlight B']);
    expect(r.steps[0]?.after).toEqual({ b: '5' });
    expect(r.steps[0]?.highlights).toEqual(['b']);
    expect(r.steps[0]?.caption).toBe('Step 1: B set to 5; A cleared; B highlighted');
  });

  it('set and clear win over a transfer into the same element, with DL0607', () => {
    const r = run(['start: A = 1', '1: set B = 5; A -> B', '2: A -> C; clear C']);
    expect(r.steps.map((s) => s.after)).toEqual([
      { a: '1', b: '5' },
      { a: '1', b: '5' },
    ]);
    expect(codes(r)).toEqual(['DL0607', 'DL0607']);
    expect(r.diagnostics[0]?.message).toBe('`set B = 5` overrides the transfer into `B` in step 1');
  });

  it('between set and clear of one element, the last listed wins', () => {
    expect(run(['1: set A = 1; clear A']).steps[0]?.after).toEqual({});
    expect(run(['1: clear A; set A = 1']).steps[0]?.after).toEqual({ a: '1' });
  });

  it('an explicit caption replaces the generated one; an empty step pauses', () => {
    const r = run(['1: caption "Fetch"; set A = 1', '2:']);
    expect(r.steps.map((s) => s.caption)).toEqual(['Fetch', 'Step 2: pause']);
  });

  it('an empty value empties the element', () => {
    expect(startState(animation(['start: A = ""']).start)).toEqual({});
  });
});

describe('state: robustness', () => {
  it('skips items naming elements the diagram lacks (DL0503 is reported by binding)', () => {
    const knows = (k: string) => k !== 'x';
    const r = run(['start: A = 1, X = 2', '1: A -> X; X -> B; set X = 3; A -> B'], knows);
    expect(r.start).toEqual({ a: '1' });
    expect(r.steps[0]?.after).toEqual({ a: '1', b: '1' });
    expect(r.steps[0]?.tokens).toHaveLength(1);
  });

  it('treats element names as data, never as object properties', () => {
    const r = run(['1: constructor -> __proto__; toString -> B']);
    expect(r.steps[0]?.tokens.map((t) => t.label)).toEqual([EMPTY_TOKEN, EMPTY_TOKEN]);
    expect(r.steps[0]?.after).toEqual({});
    const s = run(['start: __proto__ = 1', '1: __proto__ -> constructor']);
    expect(Object.keys(s.steps[0]?.after ?? {}).sort()).toEqual(['__proto__', 'constructor']);
    expect(Object.getPrototypeOf(s.steps[0]?.after)).toBe(Object.prototype);
  });

  it('is pure and deterministic, and signals never change the state (property)', () => {
    const name = fc.constantFrom('A', 'B', 'C', 'D');
    const value = fc.constantFrom('0', '1', 'x', '""');
    const item = fc.oneof(
      fc.tuple(name, fc.constantFrom('->', '~>'), name).map(([a, op, b]) => `${a} ${op} ${b}`),
      fc.tuple(name, value).map(([a, v]) => `set ${a} = ${v}`),
      name.map((a) => `clear ${a}`),
      name.map((a) => `highlight ${a}`),
    );
    const spec = fc.record({
      start: fc.array(fc.tuple(name, value), { maxLength: 4 }),
      steps: fc.array(fc.array(item, { maxLength: 4 }), { maxLength: 5 }),
    });
    fc.assert(
      fc.property(spec, ({ start, steps }) => {
        const body = [
          ...(start.length ? [`start: ${start.map(([a, v]) => `${a} = ${v}`).join(', ')}`] : []),
          ...steps.map((items, i) => `${i + 1}: ${items.join('; ')}`),
        ];
        const a = animation(body);
        const r = runSteps(a.start, a.steps);
        expect(JSON.stringify(runSteps(a.start, a.steps))).toBe(JSON.stringify(r));
        let before = r.start;
        a.steps.forEach((step, i) => {
          const frozen = JSON.stringify(before);
          const once = applyStep(before, step);
          expect(JSON.stringify(before)).toBe(frozen); // not mutated
          expect(once.after).toEqual(r.steps[i]?.after);
          // Only transfers, set and clear change anything; signals and highlights do not.
          const changers = step.items.filter(
            (x) => x.kind === 'transfer' || x.kind === 'set' || x.kind === 'clear',
          );
          if (changers.length === 0) expect(once.after).toEqual(before);
          before = once.after;
        });
      }),
      { numRuns: 300 },
    );
  });
});
