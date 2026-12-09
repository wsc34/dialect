/**
 * XSS corpus across every syntax position (WBS 8.2.1, NFR-06): every payload in every position
 * compiles to HTML with no script, no event handler, no `style` attribute and no URL with a
 * script-capable scheme. The browsers check the same documents, runtime included, in
 * `e2e/xss-positions.spec.ts`; this is the fast check on the compiled HTML.
 */
import MarkdownIt from 'markdown-it';
import { describe, expect, it } from 'vitest';
import { compile } from '../../src/compile.js';
import { lex } from '../../src/parse/lexer.js';
import { badgeText } from '../../src/runtime/badge.js';
import { corpusDocument, PAYLOADS } from './xss-corpus.js';

const markdownIt = new MarkdownIt();
const host = { renderBlocks: (md: string) => markdownIt.render(md) };

const TAG = /<([a-zA-Z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
const ATTR = /\s([^\s=/>"']+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s>]+))?/g;
const URL_ATTRS = new Set(['href', 'src', 'xlink:href', 'action', 'formaction', 'srcset', 'poster', 'data']);
const BANNED_TAGS = new Set(['script', 'iframe', 'object', 'embed', 'base', 'meta', 'link', 'form', 'style']);

/** Decodes the character references a browser would decode in an attribute value. */
function decode(value: string): string {
  return value
    .replace(/^["']|["']$/g, '')
    .replace(/&#x([0-9a-f]+);?/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);?/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&colon;/gi, ':')
    .replace(/&tab;|&newline;/gi, '')
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/** Everything in `html` that could run script or restyle the page, as readable lines. */
export function dangers(html: string): string[] {
  const found: string[] = [];
  for (const [, tag = '', attrs = ''] of html.matchAll(TAG)) {
    const name = tag.toLowerCase();
    if (BANNED_TAGS.has(name)) found.push(`<${name}>`);
    for (const [, rawAttr = '', rawValue = ''] of attrs.matchAll(ATTR)) {
      const attr = rawAttr.toLowerCase();
      if (attr.startsWith('on')) found.push(`<${name} ${attr}>`);
      if (attr === 'style') found.push(`<${name} style>`);
      if (URL_ATTRS.has(attr)) {
        // A browser strips control characters and whitespace from a URL before reading its scheme.
        const url = decode(rawValue)
          // eslint-disable-next-line no-control-regex -- control characters are what a browser strips
          .replace(/[\u0000-\u0020\u007f]/g, '')
          .toLowerCase();
        if (/^(javascript|vbscript|data|file):/.test(url))
          found.push(`<${name} ${attr}=${url.slice(0, 40)}>`);
      }
    }
  }
  return found;
}

describe('XSS corpus across every syntax position (NFR-06)', () => {
  it('the checker itself finds what it should (control)', () => {
    expect(dangers('<p>&lt;script&gt;</p><a href="#x" title="&quot; onclick=x">x</a>')).toEqual([]);
    expect(dangers('<img src=x onerror=x>')).toEqual(['<img onerror>']);
    expect(dangers('<a href="jav&#x09;ascript&colon;x">')).toEqual(['<a href=javascript:x>']);
    expect(dangers('<p style="x"><script>')).toEqual(['<p style>', '<script>']);
    expect(dangers('<svg><a xlink:href=" JavaScript:x">')).toHaveLength(1);
  });

  for (const [i, payload] of PAYLOADS.entries()) {
    it(`payload ${i + 1}: ${JSON.stringify(payload).slice(0, 48)}`, () => {
      const source = corpusDocument(payload);
      const { html, diagnostics } = compile(source, host, { file: 'xss.md' });
      expect(dangers(html)).toEqual([]);
      // The payload reached the output (escaped), through the real renderers, not only the
      // fallbacks, so the check is not vacuous.
      expect(html).toContain(`XSS${i + 1}`);
      for (const element of ['<dl-tree', '<dl-page', '<dl-diagram', '<dl-animation'])
        expect(html, element).toContain(element);
      // Diagnostics carry author text too; they are plain data, and must stay so.
      for (const d of diagnostics) expect(typeof d.message).toBe('string');
    });
  }

  it('the same holds with the page ids prefixed, as in the gallery', () => {
    for (const payload of PAYLOADS) {
      const { html } = compile(corpusDocument(payload), host, { idPrefix: 'g' });
      expect(dangers(html)).toEqual([]);
    }
  });
});

describe('line separators in diagram and animation text (WBS 8.2.1)', () => {
  it('a quoted name or value is one line: U+2028, U+2029 and U+0085 become spaces', () => {
    const strings = lex('"a\u2028b" "c\u2029d" "e\u0085f"').filter((t) => t.kind === 'string');
    expect(strings.map((t) => t.text)).toEqual(['a b', 'c d', 'e f']);
  });

  it('a badge or token never draws one, whatever reaches it (WebKit crashed drawing one)', () => {
    for (const width of [20, 200])
      expect(badgeText('a\u2028b\u2029c\u0085', width)).not.toMatch(/[\u0085\u2028\u2029]/);
  });
});
