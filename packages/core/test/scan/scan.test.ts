import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { scan, type FenceNode, type PageNode } from '../../src/scan.js';
import { outline, pagesTile, reconstruct, text } from './helpers.js';

const md = (...lines: string[]) => lines.join('\n') + '\n';
const codes = (source: string) => scan(source).diagnostics.map((d) => d.code);

describe('scan: reference sample (demo/fixtures/aqa-7517.md)', () => {
  const source = readFileSync(new URL('../../../../demo/fixtures/aqa-7517.md', import.meta.url), 'utf8');
  const result = scan(source);

  it('finds the tree, then the page with its diagram and animation', () => {
    expect(outline(result)).toEqual([
      'markdown 1-7',
      'tree 8-24',
      'markdown 25-25',
      'page(3) "4.7 Fundamentals of computer organisation and architecture" 26-51',
      '  markdown 27-33',
      '  diagram [id=cpu] 34-42',
      '  markdown 43-43',
      '  animation [for=cpu] 44-50',
    ]);
    expect(result.diagnostics).toEqual([]);
  });

  it('keeps exact positions for fence content and attributes', () => {
    const page = result.children[3] as PageNode;
    const diagram = page.children[1] as FenceNode;
    expect(diagram.lines[0]).toEqual(
      expect.objectContaining({ text: 'box CPU: CU, PC, MAR, MDR, CIR', line: 35, column: 1 }),
    );
    expect(text(source, diagram.attributesSpan)).toBe('id=cpu');
    expect(text(source, page.titleSpan)).toBe('4.7 Fundamentals of computer organisation and architecture');
  });

  it('round-trips to the original source', () => {
    expect(reconstruct(source, result)).toBe(source);
    expect(pagesTile(source, result.children)).toBe(true);
  });
});

describe('scan: fences (CommonMark rules)', () => {
  it('recognises backtick and tilde fences, any letter case, with longer closers', () => {
    const s = md('~~~~Diagram id=a', 'box A', '~~~~~~', '```tree', 'Root', '````');
    expect(outline(scan(s))).toEqual(['diagram [id=a] 1-3', 'tree 4-6']);
  });

  it('strips up to the opening indent from content lines', () => {
    const s = md('  ```tree', '    Root', ' - child', '  ```');
    const fence = scan(s).children[0] as FenceNode;
    expect(fence.lines.map((l) => [l.text, l.column])).toEqual([
      ['  Root', 3],
      ['- child', 2],
    ]);
  });

  it('does not treat 4-space or tab-indented lines as fences', () => {
    expect(outline(scan(md('    ```tree', '    Root', '    ```')))).toEqual(['markdown 1-3']);
    expect(outline(scan(md('\t```tree', 'Root', '\t```')))).toEqual(['markdown 1-3']);
  });

  it('does not open a backtick fence whose info string contains a backtick', () => {
    expect(outline(scan(md('```tree `x`', 'Root', '```')))).toEqual(['markdown 1-3']);
  });

  it('needs the same character and at least the same length to close', () => {
    const s = md('````tree', 'Root', '```', '~~~~', '````');
    const fence = scan(s).children[0] as FenceNode;
    expect(fence.lines.map((l) => l.text)).toEqual(['Root', '```', '~~~~']);
  });

  it('leaves other languages to the host as Markdown', () => {
    expect(outline(scan(md('Intro', '```js', 'x()', '```', 'Outro')))).toEqual(['markdown 1-5']);
  });

  it('warns about an unclosed fence (DL0109), which runs to the end', () => {
    const s = md('```tree', 'Root', '- a');
    expect(outline(scan(s))).toEqual(['tree 1-3 unclosed']);
    expect(codes(s)).toEqual(['DL0109']);
  });
});

describe('scan: pages (D-049)', () => {
  it('nests with the outer fence longer (recommended form)', () => {
    const s = md('::::page Outer', 'a', ':::page Inner', 'b', ':::', '::::');
    expect(outline(scan(s))).toEqual([
      'page(4) "Outer" 1-6',
      '  markdown 2-2',
      '  page(3) "Inner" 3-5',
      '    markdown 4-4',
    ]);
    expect(codes(s)).toEqual([]);
  });

  it('also nests with the inner fence longer, matching closers by exact length', () => {
    const s = md(':::page Outer', '::::page Inner', 'b', '::::', ':::');
    expect(outline(scan(s))).toEqual(['page(3) "Outer" 1-5', '  page(4) "Inner" 2-4', '    markdown 3-3']);
  });

  it('accepts `::: page`, a case-insensitive keyword, and no title', () => {
    expect(outline(scan(md('::: Page  Spaced  title ', ':::')))).toEqual(['page(3) "Spaced  title" 1-2']);
    expect(outline(scan(md(':::page', ':::')))).toEqual(['page(3) "" 1-2']);
    expect(outline(scan(md(':::pages X', ':::')))).toEqual(['markdown 1-2']); // not ours
  });

  it('treats `:::` inside a code fence as code ("code fences win")', () => {
    const s = md(':::page A', '```md', ':::', '```', ':::');
    expect(outline(scan(s))).toEqual(['page(3) "A" 1-5', '  markdown 2-4']);
  });

  it('keeps other directives in the Markdown and does not let their closers close a page', () => {
    const s = md(':::page A', ':::note', 'hi', ':::', 'after', ':::');
    expect(outline(scan(s))).toEqual(['page(3) "A" 1-6', '  markdown 2-5']);
  });

  it('reports an unclosed page (DL0106) and keeps its content', () => {
    const s = md('Intro', ':::page A', 'text', '```tree', 'Root', '```');
    expect(outline(scan(s))).toEqual([
      'markdown 1-1',
      'page(3) "A" 2-6 unclosed',
      '  markdown 3-3',
      '  tree 4-6',
    ]);
    expect(codes(s)).toEqual(['DL0106']);
  });

  it('reports a stray closer (DL0107) and keeps it as text', () => {
    const s = md('a', ':::', 'b');
    expect(outline(scan(s))).toEqual(['markdown 1-3']);
    expect(codes(s)).toEqual(['DL0107']);
  });

  it('closes the innermost shorter page on a length mismatch (DL0108)', () => {
    const s = md('::::page A', ':::page B', 'x', ':::::', '::::');
    expect(outline(scan(s))).toEqual(['page(4) "A" 1-5', '  page(3) "B" 2-4', '    markdown 3-3']);
    expect(codes(s)).toEqual(['DL0108']);
  });

  it('closes an inner page left open when its outer page closes (DL0106 on the inner)', () => {
    const s = md('::::page A', ':::page B', 'x', '::::');
    expect(outline(scan(s))).toEqual(['page(4) "A" 1-4', '  page(3) "B" 2-3 unclosed', '    markdown 3-3']);
    expect(codes(s)).toEqual(['DL0106']);
  });
});

describe('scan: front matter and line endings', () => {
  it('separates front matter at line 1', () => {
    const r = scan(md('---', 'theme: dark', '---', '# Title'));
    expect(r.frontMatter?.lines.map((l) => l.text)).toEqual(['theme: dark']);
    expect(outline(r)).toEqual(['markdown 4-4']);
  });

  it('treats unclosed front matter as Markdown (DL0104), never hiding the document', () => {
    const s = md('---', 'theme: dark', '# Title');
    const r = scan(s);
    expect(r.frontMatter).toBeUndefined();
    expect(outline(r)).toEqual(['markdown 1-3']);
    expect(codes(s)).toEqual(['DL0104']);
  });

  it('handles CRLF and CR line endings with exact offsets', () => {
    for (const eol of ['\r\n', '\r']) {
      const s = ['```tree', 'Root', '```', ':::page A', 'x', ':::'].join(eol) + eol;
      const r = scan(s);
      expect(outline(r)).toEqual(['tree 1-3', 'page(3) "A" 4-6', '  markdown 5-5']);
      expect(reconstruct(s, r)).toBe(s);
      expect((r.children[0] as FenceNode).lines[0]?.offset).toBe(s.indexOf('Root'));
    }
  });

  it('handles an empty document and a missing final newline', () => {
    expect(scan('').children).toEqual([]);
    const s = '```tree\nRoot\n```';
    expect(reconstruct(s, scan(s))).toBe(s);
  });
});

describe('scan: documented scope limits (ADR 001)', () => {
  it('treats a fence indented under a list item as top level (lists are not Dialect containers)', () => {
    // CommonMark puts this fence inside the list item; Dialect lifts it to the top level.
    // Documented in the syntax guide: put Dialect blocks at the top level or inside a page.
    expect(outline(scan(md('- item', '  ```tree', '  Root', '  ```')))).toEqual(['markdown 1-1', 'tree 2-4']);
  });

  it('does not look inside blockquotes', () => {
    expect(outline(scan(md('> ```tree', '> Root', '> ```')))).toEqual(['markdown 1-3']);
  });
});
