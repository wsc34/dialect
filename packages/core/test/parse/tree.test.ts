import { readFileSync } from 'node:fs';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { TreeNode } from '../../src/ast.js';
import { parseTree } from '../../src/parse/tree.js';
import { scan, type FenceNode } from '../../src/scan.js';

const fenceOf = (source: string): FenceNode => {
  const node = scan(source).children.find((n) => n.kind === 'fence');
  if (node?.kind !== 'fence') throw new Error('no fence');
  return node;
};
const tree = (body: string[], info = '') => {
  const source = ['```tree' + (info ? ' ' + info : ''), ...body, '```', ''].join('\n');
  return { source, ...parseTree(fenceOf(source), 0) };
};
/** Outline: one line per node, indented by depth. */
const outline = (node: TreeNode | undefined): string[] =>
  node ? [`${'  '.repeat(node.depth)}${node.title.text}`, ...node.children.flatMap(outline)] : [];
const codes = (r: { diagnostics: readonly { code: string }[] }) => r.diagnostics.map((d) => d.code);

describe('tree: reference sample', () => {
  const source = readFileSync(new URL('../../../../demo/fixtures/aqa-7517.md', import.meta.url), 'utf8');
  const fence = scan(source).children.find((n) => n.kind === 'fence') as FenceNode;
  const r = parseTree(fence, 0);

  it('has the root and 14 topics, with no diagnostics', () => {
    expect(r.block?.root.title.text).toBe('AQA 7517');
    expect(r.block?.root.children).toHaveLength(14);
    expect(r.block?.root.children[6]?.title.key).toBe(
      '4.7 fundamentals of computer organisation and architecture',
    );
    expect(r.diagnostics).toEqual([]);
  });

  it('assigns stable ids in document order and keeps exact title spans', () => {
    const n = r.block?.root.children[6];
    expect([r.block?.id, r.block?.root.id, n?.id]).toEqual(['tree0', 'tree0.n0', 'tree0.n7']);
    const span = n?.title.span;
    expect(span && source.slice(span.start.offset, span.end.offset)).toBe(n?.title.source);
    expect(span?.start).toEqual(expect.objectContaining({ line: 16, column: 3 }));
  });

  it('defaults to open=2 (D-014)', () => {
    expect(r.block?.open).toBe(2);
  });

  it('defaults to the chart layout (FR-25, D-069)', () => {
    expect(r.block?.layout).toBe('chart');
  });
});

describe('tree: layout attribute (WBS 5.4.3, D-092)', () => {
  it('takes chart or outline', () => {
    expect(tree(['Root', '- A'], 'layout=outline').block?.layout).toBe('outline');
    expect(tree(['Root', '- A'], 'layout=chart').block?.layout).toBe('chart');
  });

  it('warns about any other value and uses the chart (DL0102)', () => {
    const r = tree(['Root', '- A'], 'layout=grid');
    expect(codes(r)).toEqual(['DL0102']);
    expect(r.block?.layout).toBe('chart');
  });
});

describe('tree: structure (grammar §3.1)', () => {
  it('builds the §3.4 example: 6 levels deep, mixed markers', () => {
    const r = tree([
      'AQA 7517',
      '- 4.1 Fundamentals of programming',
      '- 4.7 Fundamentals of computer organisation and architecture',
      '  - 4.7.1 Internal hardware components',
      '    - Processor',
      '      * Registers',
      '        + Program counter',
    ]);
    expect(outline(r.block?.root)).toEqual([
      'AQA 7517',
      '  4.1 Fundamentals of programming',
      '  4.7 Fundamentals of computer organisation and architecture',
      '    4.7.1 Internal hardware components',
      '      Processor',
      '        Registers',
      '          Program counter',
    ]);
    expect(codes(r)).toEqual([]);
  });

  it('closes levels back to a matching indent', () => {
    const r = tree(['R', '- a', '  - b', '    - c', '- d', '  - e']);
    expect(outline(r.block?.root)).toEqual(['R', '  a', '    b', '      c', '  d', '    e']);
  });

  it('counts tabs as columns to the next multiple of 4', () => {
    const r = tree(['R', '- a', '\t- b', '    - c']);
    expect(outline(r.block?.root)).toEqual(['R', '  a', '    b', '    c']);
    expect(codes(r)).toEqual([]);
  });

  it('places an inconsistently indented item under the nearest shallower item (DL0204)', () => {
    const r = tree(['R', '- a', '    - b', '  - c']);
    expect(outline(r.block?.root)).toEqual(['R', '  a', '    b', '    c']);
    expect(r.diagnostics.map((d) => [d.code, d.message])).toEqual([
      ['DL0204', 'inconsistent indentation; placed under `a`'],
    ]);
  });

  it('makes the least-indented items children of the root, wherever they start', () => {
    const r = tree(['R', '  - a', '- b']);
    expect(outline(r.block?.root)).toEqual(['R', '  a', '  b']);
    expect(codes(r)).toEqual([]);
  });

  it('removes a marker from the root line (DL0202)', () => {
    const r = tree(['- AQA 7517', '- 4.1']);
    expect(outline(r.block?.root)).toEqual(['AQA 7517', '  4.1']);
    expect(codes(r)).toEqual(['DL0202']);
  });

  it('keeps a line without a marker as a sibling of the previous item (DL0203)', () => {
    const r = tree(['R', '- a', '  - b', 'See also', '-not-a-marker']);
    expect(outline(r.block?.root)).toEqual(['R', '  a', '    b', '    See also', '    -not-a-marker']);
    expect(codes(r)).toEqual(['DL0203', 'DL0203']);
  });

  it('drops empty items (DL0205), keeping the rest', () => {
    const r = tree(['R', '- ', '-', '- a']);
    expect(outline(r.block?.root)).toEqual(['R', '  a']);
    expect(codes(r)).toEqual(['DL0205', 'DL0205']);
  });

  it('reports an empty tree (DL0201) and returns no block', () => {
    const r = tree(['', '   ']);
    expect(r.block).toBeUndefined();
    expect(codes(r)).toEqual(['DL0201']);
  });

  it('ignores blank lines anywhere', () => {
    expect(outline(tree(['', 'R', '', '- a', '', '  - b']).block?.root)).toEqual(['R', '  a', '    b']);
  });
});

describe('tree: titles (grammar §3.2)', () => {
  it('strips inline Markdown for text and key, keeping the source', () => {
    const r = tree(['R', '- **4.7**  Fundamentals of *computer*   organisation']);
    const title = r.block?.root.children[0]?.title;
    expect(title).toEqual(
      expect.objectContaining({
        source: '**4.7**  Fundamentals of *computer*   organisation',
        text: '4.7 Fundamentals of computer organisation',
        key: '4.7 fundamentals of computer organisation',
      }),
    );
  });

  it('shows links as plain text with DL0305', () => {
    const r = tree(['R', '- [4.2 Data](https://example.com)']);
    expect(r.block?.root.children[0]?.title.key).toBe('4.2 data');
    expect(codes(r)).toEqual(['DL0305']);
  });

  it('removes bidirectional controls with DL0306, keeping right-to-left text (A1-16)', () => {
    const r = tree([
      'R',
      '- abc\u202Efed \u2067\u05E9\u05DC\u05D5\u05DD\u2069',
      '- \u05E9\u05DC\u05D5\u05DD',
    ]);
    const [spoofed, hebrew] = r.block?.root.children ?? [];
    expect(spoofed?.title.source).toBe('abcfed \u05E9\u05DC\u05D5\u05DD');
    expect(spoofed?.title.text).toBe('abcfed \u05E9\u05DC\u05D5\u05DD');
    expect(hebrew?.title.text).toBe('\u05E9\u05DC\u05D5\u05DD');
    expect(codes(r)).toEqual(['DL0306']);
  });

  it('normalises to NFC for matching', () => {
    const r = tree(['R', '- Café', '- Café']);
    const [a, b] = r.block?.root.children ?? [];
    expect(a?.title.key).toBe(b?.title.key);
  });
});

describe('tree: open attribute (grammar §3.3)', () => {
  it.each([
    ['open=all', 'all'],
    ['open=3', 3],
  ])('%s', (info, open) => {
    expect(tree(['R'], info).block?.open).toBe(open);
  });

  it('rejects invalid values and unknown keys, keeping the default', () => {
    const r = tree(['R'], 'open=0 depth=2');
    expect(r.block?.open).toBe(2);
    expect(codes(r)).toEqual(['DL0102', 'DL0101']);
  });
});

describe('tree: properties', () => {
  const line = fc
    .tuple(
      fc.constantFrom('', ' ', '  ', '   ', '    ', '\t', '      '),
      fc.constantFrom('- ', '* ', '+ ', '-', '', '- ', '- '),
      fc.constantFrom('a', 'B c', '*x*', '[l](u)', '', ' ', '`k`'),
    )
    .map(([i, m, t]) => i + m + t);

  it('never throws, keeps every non-empty line as one node, and nests consistently', () => {
    fc.assert(
      fc.property(fc.array(line, { maxLength: 30 }), (body) => {
        const r = tree(body);
        const nodes: TreeNode[] = [];
        const walk = (n: TreeNode): void => {
          nodes.push(n);
          for (const c of n.children) {
            expect(c.depth).toBe(n.depth + 1);
            walk(c);
          }
        };
        if (r.block) walk(r.block.root);
        const dropped = r.diagnostics.filter((d) => d.code === 'DL0205').length;
        const nonBlank = body.filter((l) => l.trim() !== '').length;
        expect(nodes.length + dropped).toBe(nonBlank);
        expect(new Set(nodes.map((n) => n.id)).size).toBe(nodes.length);
        for (const n of nodes)
          expect(r.source.slice(n.title.span.start.offset, n.title.span.end.offset)).toBe(n.title.source);
      }),
      { numRuns: 3000 },
    );
  });
});
