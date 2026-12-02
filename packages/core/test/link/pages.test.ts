import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Block, TreeBlock } from '../../src/ast.js';
import { link, slugify, walk } from '../../src/link.js';
import { parse } from '../../src/parse/document.js';

const md = (...lines: string[]) => lines.join('\n') + '\n';
const trees = (blocks: readonly Block[]): TreeBlock[] =>
  blocks.flatMap((b) => (b.type === 'tree' ? [b] : b.type === 'page' ? trees(b.children) : []));
/** Title text of every node that opens a page, with the page slug. */
const opened = (source: string) => {
  const doc = parse(source);
  const result = link(doc);
  const nodes = trees(doc.blocks).flatMap((t) => walk(t.root));
  return {
    result,
    targets: nodes
      .filter((n) => result.nodeTargets[n.id])
      .map((n) => [n.title.text, result.nodeTargets[n.id]]),
  };
};

describe('link: matching (FR-10)', () => {
  it('matches across spacing and letter case, but numbering is part of the title', () => {
    const { targets } = opened(
      md(
        '```tree',
        'R',
        '- 4.7  Fundamentals of  Computing',
        '- Fundamentals of Computing',
        '```',
        ':::page 4.7 fundamentals of computing',
        ':::',
      ),
    );
    expect(targets).toEqual([['4.7 Fundamentals of Computing', '4-7-fundamentals-of-computing']]);
  });

  it('matches NFC and NFD forms of an accented title', () => {
    const { targets } = opened(md('```tree', 'R', '- Café systems', '```', ':::page Café systems', ':::'));
    expect(targets).toHaveLength(1);
  });

  it('matches through inline Markdown on either side', () => {
    const { targets } = opened(md('```tree', 'R', '- **Registers**', '```', ':::page `Registers`', ':::'));
    expect(targets).toEqual([['Registers', 'registers']]);
  });
});

describe('link: nodes in any tree, at any depth (FR-11)', () => {
  const source = md(
    '```tree',
    'Processor',
    '- Registers',
    '  - Special purpose',
    '    - Address',
    '      - Fetch',
    '        - Program counter',
    '```',
    'Some text.',
    '```tree',
    'Revision list',
    '- Processor',
    '- Program counter',
    '```',
    ':::page Processor',
    'The root of the first tree opens this page.',
    ':::',
    ':::page Program counter',
    'Depth 5 in the first tree, depth 1 in the second.',
    ':::',
  );

  it('links a root node, a node at depth 5 and nodes in a second tree', () => {
    const { targets, result } = opened(source);
    expect(targets).toEqual([
      ['Processor', 'processor'],
      ['Program counter', 'program-counter'],
      ['Processor', 'processor'],
      ['Program counter', 'program-counter'],
    ]);
    expect(result.pages.map((p) => [p.slug, p.presentation])).toEqual([
      ['processor', 'card'],
      ['program-counter', 'card'],
    ]);
    expect(result.diagnostics).toEqual([]);
  });

  it('links the depth-5 node', () => {
    const doc = parse(source);
    const deep = walk((trees(doc.blocks)[0] as TreeBlock).root).find((n) => n.depth === 5);
    expect(deep && link(doc).nodeTargets[deep.id]).toBe('program-counter');
  });

  it('links both of two same-titled nodes in one tree, with one info diagnostic (DL0304)', () => {
    const { targets, result } = opened(
      md(
        '```tree',
        'R',
        '- A',
        '  - Registers',
        '- B',
        '  - Registers',
        '- Unused',
        '- Unused',
        '```',
        ':::page Registers',
        ':::',
      ),
    );
    expect(targets).toEqual([
      ['Registers', 'registers'],
      ['Registers', 'registers'],
    ]);
    expect(result.diagnostics.map((d) => [d.code, d.message, d.span.start.line, d.related?.length])).toEqual([
      ['DL0304', '`Registers` appears 2 times in this tree; all open the same page', 6, 2],
    ]);
  });
});

describe('link: presentation', () => {
  it('marks unmatched pages as orphans and later same-titled pages as duplicates', () => {
    const { result } = opened(
      md(
        '```tree',
        'R',
        '- A',
        '```',
        ':::page A',
        ':::',
        ':::page A',
        ':::',
        ':::page B',
        ':::',
        ':::page',
        ':::',
      ),
    );
    expect(result.pages.map((p) => [p.pageId, p.slug, p.presentation])).toEqual([
      ['page0', 'a', 'card'],
      ['page1', 'a-2', 'duplicate'],
      ['page2', 'b', 'orphan'],
    ]);
  });

  it('links nested pages', () => {
    const doc = parse(
      readFileSync(new URL('../../../../demo/fixtures/nested-pages.md', import.meta.url), 'utf8'),
    );
    expect(link(doc).pages.map((p) => p.presentation)).toEqual(['card', 'card', 'card']);
  });
});

describe('link: slugs (grammar §4.3, FR-32)', () => {
  it.each([
    [
      '4.7 fundamentals of computer organisation and architecture',
      '4-7-fundamentals-of-computer-organisation-and-architecture',
    ],
    ['café & crème', 'cafe-creme'],
    ['ﬁle ①', 'file-1'],
    ['——', 'page'],
    ['日本語', 'page'],
    ['a'.repeat(70), 'a'.repeat(64)],
    [`${'a'.repeat(63)} b`, 'a'.repeat(63)],
  ])('%s → %s', (key, slug) => {
    expect(slugify(key)).toBe(slug);
  });

  it('numbers repeated slugs in document order, avoiding natural collisions', () => {
    const { result } = opened(md(':::page X 2', ':::', ':::page X', ':::', ':::page x!', ':::'));
    expect(result.pages.map((p) => p.slug)).toEqual(['x-2', 'x', 'x-3']);
  });
});
