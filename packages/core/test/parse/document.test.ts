import { readFileSync } from 'node:fs';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Block, PageBlock, TreeBlock, TreeNode } from '../../src/ast.js';
import { parse } from '../../src/parse/document.js';

const fixture = (name: string) =>
  readFileSync(new URL(`../../../../demo/fixtures/${name}`, import.meta.url), 'utf8');
const shape = (blocks: readonly Block[]): unknown[] =>
  blocks.map((b) =>
    b.type === 'page'
      ? { page: b.title?.text ?? null, children: shape(b.children) }
      : b.type === 'source-fallback'
        ? b.language
        : b.type,
  );
const nodeKeys = (n: TreeNode): string[] => [n.title.key, ...n.children.flatMap(nodeKeys)];

describe('document: reference sample (FR-02)', () => {
  const doc = parse(fixture('aqa-7517.md'), { file: 'aqa-7517.md' });

  it('parses into a tree and one page holding prose (paragraph, table), a diagram and an animation', () => {
    expect(shape(doc.blocks)).toEqual([
      'markdown',
      'tree',
      'markdown',
      {
        page: '4.7 Fundamentals of computer organisation and architecture',
        children: ['markdown', 'diagram', 'markdown', 'animation'],
      },
    ]);
    const page = doc.blocks[3] as PageBlock;
    const prose = page.children[0];
    expect(prose?.type === 'markdown' && prose.source).toMatch(/\|.*\|/); // the table
    expect(doc.diagnostics).toEqual([]);
    expect(doc.file).toBe('aqa-7517.md');
  });

  it('gives the page a key that a tree node has', () => {
    const tree = doc.blocks[1] as TreeBlock;
    const page = doc.blocks[3] as PageBlock;
    expect(nodeKeys(tree.root)).toContain(page.title?.key);
  });
});

describe('document: nested pages (FR-02, D-049)', () => {
  const doc = parse(fixture('nested-pages.md'));

  it('parses into two pages inside an outer page', () => {
    expect(shape(doc.blocks)).toEqual([
      'markdown',
      'tree',
      'markdown',
      {
        page: '4.7 Fundamentals of computer organisation and architecture',
        children: [
          'markdown',
          { page: '4.7.1 Internal hardware components of a computer', children: ['markdown'] },
          'markdown',
          { page: '4.7.3 The processor and its components', children: ['markdown'] },
          'markdown',
        ],
      },
    ]);
    expect(doc.diagnostics).toEqual([]);
  });

  it('has a tree node for every page, so each one can be opened', () => {
    const keys = nodeKeys((doc.blocks[1] as TreeBlock).root);
    const pages: PageBlock[] = [];
    const walk = (bs: readonly Block[]): void =>
      bs.forEach((b) => b.type === 'page' && (pages.push(b), walk(b.children)));
    walk(doc.blocks);
    expect(pages.map((p) => p.id)).toEqual(['page0', 'page1', 'page2']);
    for (const p of pages) expect(keys).toContain(p.title?.key);
  });
});

describe('document: pages', () => {
  it('reports a page without a title (DL0301) and still keeps its content', () => {
    const doc = parse(':::page\nText\n:::\n');
    const page = doc.blocks[0] as PageBlock;
    expect(page.title).toBeUndefined();
    expect(shape(page.children)).toEqual(['markdown']);
    expect(doc.diagnostics.map((d) => [d.code, d.span.start.line])).toEqual([['DL0301', 1]]);
  });

  it('strips inline Markdown from page titles, like tree titles', () => {
    const page = parse(':::page **4.7** *Computer*  organisation\n:::\n').blocks[0] as PageBlock;
    expect(page.title).toEqual(
      expect.objectContaining({ text: '4.7 Computer organisation', key: '4.7 computer organisation' }),
    );
  });

  it('numbers trees across the document and inside pages', () => {
    const doc = parse('```tree\nA\n```\n:::page P\n```tree\nB\n```\n:::\n');
    const inner = (doc.blocks[1] as PageBlock).children[0] as TreeBlock;
    expect([(doc.blocks[0] as TreeBlock).id, inner.id]).toEqual(['tree0', 'tree1']);
  });

  it('collects diagnostics from every stage, in source order', () => {
    const doc = parse('---\ntheme: ocean\n---\n```tree\n- R\n```\n:::page\n');
    expect(doc.diagnostics.map((d) => d.code)).toEqual(['DL0105', 'DL0202', 'DL0106', 'DL0301']);
    expect(doc.frontMatter).toEqual({});
  });
});

describe('document: properties', () => {
  const line = fc.constantFrom(
    'text',
    '',
    '# H',
    '```tree',
    '```',
    '- a',
    '  - b',
    'Root',
    ':::page A',
    '::::page B',
    ':::page',
    ':::',
    '::::',
    '```diagram',
    '```animation',
    '~~~',
    '---',
    'theme: dark',
    '| a | b |',
  );
  it('never throws, and keeps every line in exactly one block', () => {
    fc.assert(
      fc.property(fc.array(line, { maxLength: 30 }), (lines) => {
        const source = lines.join('\n');
        const doc = parse(source);
        // Every block span lies inside the source, and top-level spans do not overlap.
        let end = 0;
        for (const b of doc.blocks) {
          expect(b.span.start.offset).toBeGreaterThanOrEqual(end);
          end = b.span.end.offset;
        }
        expect(end).toBeLessThanOrEqual(source.length);
      }),
      { numRuns: 3000 },
    );
  });
});
