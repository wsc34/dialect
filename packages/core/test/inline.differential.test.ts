/**
 * The plain text of inline titles must match what a CommonMark renderer (markdown-it) shows.
 */
import fc from 'fast-check';
import MarkdownIt from 'markdown-it';

import { describe, expect, it } from 'vitest';
import { inlineText } from '../src/inline.js';

const markdownIt = new MarkdownIt('commonmark').enable('strikethrough');
type Token = ReturnType<typeof markdownIt.parseInline>[number];

function plain(tokens: readonly Token[]): string {
  return tokens
    .map((t) => {
      if (['text', 'text_special', 'code_inline', 'html_inline'].includes(t.type)) return t.content;
      if (t.type === 'image') return plain(t.children ?? []);
      if (t.type === 'softbreak' || t.type === 'hardbreak') return '\n';
      return '';
    })
    .join('');
}
const reference = (s: string): string => plain(markdownIt.parseInline(s, {})[0]?.children ?? []);
const linkCount = (tokens: readonly Token[]): number =>
  tokens.reduce(
    (n, t) => n + (t.type === 'link_open' || t.type === 'image' ? 1 : 0) + linkCount(t.children ?? []),
    0,
  );

describe('inline plain text', () => {
  it.each([
    ['4.7 Fundamentals of *computer* organisation', '4.7 Fundamentals of computer organisation'],
    ['**Registers** and `MAR`', 'Registers and MAR'],
    ['[4.2 Data](https://example.com)', '4.2 Data'],
    ['![CPU diagram](cpu.png "t")', 'CPU diagram'],
    ['snake_case_name', 'snake_case_name'],
    ['2 * 3 * 4', '2 * 3 * 4'],
    ['~~old~~ new', 'old new'],
    ['\\*not emphasis\\*', '*not emphasis*'],
    ['a <b>bold</b> &amp; &#65;', 'a <b>bold</b> & A'],
    ['<https://example.com>', 'https://example.com'],
    ['[unclosed link', '[unclosed link'],
    // An opener pushed where a matched one was removed is still reachable (CI seed -1998502641).
    ['.*(a**,***&lt;**', '.(a**,<'],
    ['[]*(a**,***&lt;**', '[](a**,<'],
  ])('%s', (source, expected) => {
    expect(inlineText(source).text).toBe(expected);
    expect(reference(source)).toBe(expected);
  });

  it('counts links and images (DL0305)', () => {
    expect(inlineText('[a](x) and ![b](y) and <http://z>').links).toBe(3);
    expect(inlineText('[a][ref]').links).toBe(0);
    expect(inlineText('[a][ref]', new Set(['REF'])).links).toBe(1);
  });

  it('matches markdown-it on generated titles', () => {
    const piece = fc.constantFrom(
      'a',
      'b c',
      ' ',
      '  ',
      '4.7',
      'é',
      '.',
      ',',
      '(',
      ')',
      '"',
      "'",
      '*',
      '**',
      '***',
      '_',
      '__',
      '~~',
      '~',
      '`',
      '``',
      '\\',
      '\\*',
      '\\_',
      '[',
      ']',
      '](',
      '](x)',
      '](<a b>)',
      '](x "t")',
      '![',
      '[]',
      '](x))',
      '](x(y))',
      '<b>',
      '</b>',
      '<http://x.y>',
      '<a@b.c>',
      '<',
      '>',
      '&amp;',
      '&#65;',
      '&lt;',
    );
    fc.assert(
      fc.property(fc.array(piece, { maxLength: 14 }), (parts) => {
        const s = parts.join('');
        fc.pre(s.trim() === s && s !== '');
        const ours = inlineText(s);
        expect(ours.text).toBe(reference(s));
        expect(ours.links).toBe(linkCount(markdownIt.parseInline(s, {})[0]?.children ?? []));
      }),
      { numRuns: 20000 },
    );
  });

  it('stays fast on hostile input', () => {
    const t0 = performance.now();
    for (const s of [
      '['.repeat(5000),
      '!['.repeat(3000) + ']'.repeat(3000),
      '*a_'.repeat(3000),
      '`'.repeat(4000) + 'x',
      '[a]('.repeat(2000),
    ]) {
      inlineText(s);
    }
    expect(performance.now() - t0).toBeLessThan(2000);
  });
});
