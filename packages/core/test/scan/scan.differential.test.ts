/**
 * Differential and property tests for the scanner (WBS 2.2.1, ADR 001, NFR-08).
 *
 * markdown-it is a CommonMark-compliant reference. For generated documents with no directives,
 * the Dialect fences we find (line range, language, content) must equal markdown-it's top-level
 * fences. We compare against markdown-it rather than copying the CommonMark spec examples
 * (the spec text is CC-BY-SA, which does not mix well with this MIT repository).
 */
import fc from 'fast-check';
import MarkdownIt from 'markdown-it';
import { describe, expect, it } from 'vitest';
import { scan, type FenceNode, type ScanNode } from '../../src/scan.js';
import { pagesTile, reconstruct } from './helpers.js';

const markdownIt = new MarkdownIt('commonmark');
const DIALECT = new Set(['tree', 'diagram', 'animation']);

/** Lines chosen to stress fence detection. No lists or blockquotes: those are not Dialect containers. */
const fenceLine = fc.constantFrom(
  '```',
  '````',
  '`````',
  '~~~',
  '~~~~',
  '```tree',
  '```TREE',
  '``` diagram id=x',
  '````animation for=x',
  '~~~tree open=all',
  '~~~ diagram `ok in tildes`',
  '```js',
  '```text',
  '~~~md',
  '```tree `bad`',
  '```diagram`',
  ' ```tree',
  '  ```',
  '   ~~~',
  '   ```tree',
  '    ```tree',
  '    ```',
  '\t```tree',
  ' \t```',
  '``` ',
  '```   ',
  '~~~ ~~~',
  '``',
  '~~',
);
const textLine = fc.constantFrom(
  '',
  '',
  'Root',
  'not a list - here',
  'text with `code`',
  '    indented',
  '  box A',
  '#',
  'Heading',
  '***',
);
const line = fc.oneof({ weight: 3, arbitrary: fenceLine }, { weight: 4, arbitrary: textLine });
const eol = fc.constantFrom('\n', '\n', '\r\n', '\r');
const doc = fc
  .tuple(fc.array(line, { maxLength: 18 }), eol, fc.boolean())
  .map(([lines, e, finalEol]) => lines.join(e) + (finalEol && lines.length ? e : ''));

interface Fence {
  start: number;
  end: number;
  language: string;
  content: string[];
}

function ours(source: string): Fence[] {
  return scan(source)
    .children.filter((n): n is FenceNode => n.kind === 'fence')
    .map((f) => ({
      start: f.span.start.line - 1,
      end: f.span.end.column === 1 ? f.span.end.line - 1 : f.span.end.line,
      language: f.language,
      content: f.lines.map((l) => l.text),
    }));
}

function reference(source: string): Fence[] {
  return markdownIt
    .parse(source, {})
    .filter((t) => t.type === 'fence' && t.level === 0 && t.map)
    .map((t) => ({ t, language: (t.info.trim().split(/\s/, 1)[0] ?? '').toLowerCase() }))
    .filter(({ language }) => DIALECT.has(language))
    .map(({ t, language }) => ({
      start: (t.map as [number, number])[0],
      end: (t.map as [number, number])[1],
      language,
      // markdown-it ends each content line with \n, except a last line at end of input.
      content: t.content === '' ? [] : t.content.replace(/\n$/, '').split('\n'),
    }));
}

describe('scan vs markdown-it (CommonMark reference)', () => {
  it('finds exactly the same Dialect fences, with the same content', () => {
    fc.assert(
      fc.property(doc, (source) => {
        expect(ours(source)).toEqual(reference(source));
      }),
      { numRuns: 4000 },
    );
  });

  it('agrees on line and paragraph separators, which end no line (WBS 8.2.1)', () => {
    for (const sep of ['\u2028', '\u2029', '\u0085']) {
      for (const source of [
        `\`\`\`tree layout="a${sep}b"\nRoot\n- x\n\`\`\`\n`,
        `\`\`\`diagram title=a${sep}b\nbox A\n\`\`\`\n`,
        `\`\`\`text ${sep}\n:::page X\n\`\`\`tree\nR\n\`\`\`\n:::\n\`\`\`\n`,
      ]) {
        expect(ours(source)).toEqual(reference(source));
      }
    }
  });
});

describe('scan properties', () => {
  const anyLine = fc.oneof(
    line,
    fc.constantFrom(
      ':::page A',
      '::::page B',
      ':::page',
      '::: page  C ',
      ':::note',
      ':::',
      '::::',
      ':::::',
      '---',
      '...',
    ),
    fc.string({ maxLength: 12 }),
  );
  const anyDoc = fc.tuple(fc.array(anyLine, { maxLength: 24 }), eol).map(([lines, e]) => lines.join(e));

  it('never throws, and always round-trips to the original source', () => {
    fc.assert(
      fc.property(anyDoc, (source) => {
        const result = scan(source);
        expect(reconstruct(source, result)).toBe(source);
        expect(pagesTile(source, result.children)).toBe(true);
      }),
      { numRuns: 4000 },
    );
  });

  it('only reports diagnostics that point inside the document', () => {
    fc.assert(
      fc.property(anyDoc, (source) => {
        for (const d of scan(source).diagnostics) {
          expect(d.span.start.offset).toBeGreaterThanOrEqual(0);
          expect(d.span.end.offset).toBeLessThanOrEqual(source.length);
        }
      }),
      { numRuns: 2000 },
    );
  });

  it('gives every node a non-empty span (nothing is invented)', () => {
    const walk = (list: readonly ScanNode[]): boolean =>
      list.every((n) => n.span.end.offset > n.span.start.offset && (n.kind !== 'page' || walk(n.children)));
    fc.assert(
      fc.property(anyDoc, (source) => walk(scan(source).children)),
      { numRuns: 2000 },
    );
  });
});
