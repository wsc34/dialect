/**
 * A1-05: hostile but valid input stays within the build budget (NFR-04: 3 s per document).
 * Generous limits: these catch quadratic behaviour, not small slowdowns.
 */
import MarkdownIt from 'markdown-it';
import { describe, expect, it } from 'vitest';
import { compile } from '../../src/compile.js';
import { inlineText } from '../../src/inline.js';

const markdownIt = new MarkdownIt();
const host = { renderBlocks: (md: string) => markdownIt.render(md) };

function timed(run: () => void): number {
  const t0 = performance.now();
  run();
  return performance.now() - t0;
}

describe('hostile input (A1-05)', () => {
  it('emphasis runs in a title stay near-linear', () => {
    const small = timed(() => inlineText('*a_'.repeat(5_000)));
    const large = timed(() => inlineText('*a_'.repeat(40_000)));
    expect(large).toBeLessThan(1_000);
    expect(large / Math.max(small, 1)).toBeLessThan(30); // 8× input; quadratic would be ~64×
  });

  it('agrees with markdown-it on mixed hostile runs', () => {
    for (const title of [
      '*a_'.repeat(50),
      '_*'.repeat(40) + 'x' + '*_'.repeat(40),
      '**a*'.repeat(30),
      '~~a~'.repeat(30),
    ]) {
      const expected = markdownIt
        .renderInline(title)
        .replace(/<[^>]+>/g, '')
        .replace(/&amp;/g, '&');
      expect(inlineText(title).text).toBe(expected);
    }
  });

  it('thousands of orphan pages get suggestions within budget', () => {
    const n = 3_000;
    const tree = ['```tree', 'Root', ...Array.from({ length: n }, (_, k) => `- Topic number ${k}`), '```'];
    const pages = Array.from({ length: n }, (_, k) => `:::page Topic numbr ${k}\nx\n:::\n`);
    const source = [...tree, '', ...pages].join('\n');
    let result: ReturnType<typeof compile> | undefined;
    expect(timed(() => (result = compile(source, host)))).toBeLessThan(1_000); // ~120 ms locally
    const orphans = result?.diagnostics.filter((d) => d.code === 'DL0303') ?? [];
    expect(orphans).toHaveLength(n);
    // The shared budget still gives the first orphans a suggestion; later ones just have none.
    expect(orphans[0]?.suggestion).toBe('did you mean `Topic number 0`?');
  });
});
