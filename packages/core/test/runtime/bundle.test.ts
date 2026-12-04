/**
 * WBS 3.1.2: the runtime bundle guard (NFR-03, D-041) rejects what it must, and the real
 * runtime passes it.
 */
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain .mjs build script without type declarations
import { bundle } from '../../../../scripts/build-runtime.mjs';

type Bundle = { code: string; problems: string[]; modules: number };
const run = bundle as (entry: string, allowedDir?: string) => Promise<Bundle>;
const fixtures = 'packages/core/test/runtime/fixtures/';

describe('runtime bundle guard', () => {
  it('passes the real runtime', async () => {
    const result = await run('packages/core/src/runtime/index.ts');
    expect(result.problems).toEqual([]);
    expect(result.code).toContain('dl-tree');
    // Routes are found at build time (FR-71): no routing code or messages in the runtime.
    expect(result.code).not.toMatch(/equally short|no route from|distancesTo/);
  });

  it('rejects code from outside the runtime folder (e.g. the compiler)', async () => {
    const result = await run(`${fixtures}imports-compiler.ts`, fixtures);
    expect(result.problems.some((p) => p.includes('packages/core/src/compile.ts'))).toBe(true);
  });

  it('rejects eval', async () => {
    const result = await run(`${fixtures}uses-eval.ts`, fixtures);
    expect(result.problems).toContain('contains eval (blocked by CSP or banned, D-041)');
  });

  for (const sink of ['outer', 'fragment', 'parser', 'srcdoc', 'unsafe']) {
    it(`rejects every HTML string sink: ${sink} (A2-14)`, async () => {
      const result = await run(`${fixtures}html-${sink}.ts`, fixtures);
      expect(result.problems.some((p) => p.includes('HTML strings'))).toBe(true);
    });
  }
});
