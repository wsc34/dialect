/**
 * The markdown-it adapter (WBS 7.1.1; FR-01, FR-81; ADR 005; A1-15).
 */
import { readdirSync, readFileSync } from 'node:fs';
import fc from 'fast-check';
import MarkdownIt, { type StateCore } from 'markdown-it';
import { describe, expect, it } from 'vitest';
import dialect, { type DialectEnv } from '../src/index.js';
import { compile, type Diagnostic } from '@dialect-md/core';

const fixtures = new URL('../../../demo/fixtures/', import.meta.url);
const snapshots = new URL('../../core/test/__snapshots__/html/', import.meta.url);
const names = readdirSync(fixtures)
  .filter((n) => n.endsWith('.md'))
  .sort();
const source = (name: string): string => readFileSync(new URL(name, fixtures), 'utf8');
const md = (...lines: string[]): string => lines.join('\n') + '\n';

describe('every gallery fixture renders as the core renders it (FR-81)', () => {
  // The core's HTML snapshots are made with a plain markdown-it host; the plugin must match them
  // byte for byte, so the CLI (which uses the plugin, 7.2.1) and the plugin agree.
  it.each(names)('%s', (name) => {
    const html = new MarkdownIt().use(dialect, { file: name }).render(source(name));
    const expected = readFileSync(new URL(name.replace(/\.md$/, '.html'), snapshots), 'utf8');
    expect(html).toBe(expected);
  });
});

describe('the host stays the host (ADR 005)', () => {
  it('leaves documents without Dialect blocks as markdown-it renders them (FR-01)', () => {
    // Own examples of each base feature (the spec text is CC-BY-SA and is not copied, D-108).
    const examples = [
      md('# Heading', '', 'A paragraph with *emphasis*, **strong**, `code` and ~~strikethrough~~.'),
      md('1. one', '2. two', '   - nested', '', '> quoted', '', '---'),
      md('```js', 'const x = 1;', '```', '', '    indented code'),
      md('A [link](https://example.com "title") and <https://example.org>.'),
      md('[ref]: https://example.com', '', 'See [the reference][ref].'),
      md('Text with <b>raw HTML</b>, escaped by default.'),
      md('Line one  ', 'line two', '', '\\* not a list'),
    ];
    for (const ex of examples) {
      expect(new MarkdownIt().use(dialect).render(ex)).toBe(new MarkdownIt().render(ex));
      expect(new MarkdownIt('commonmark').use(dialect).render(ex)).toBe(
        new MarkdownIt('commonmark').render(ex),
      );
    }
  });

  it('changes a GFM table only by the documented enhancement (FR-01, FR-40)', () => {
    const table = md('| Name | Value |', '|------|-------|', '| PC | 0 |');
    const plain = new MarkdownIt().render(table);
    const html = new MarkdownIt().use(dialect).render(table);
    // A labelled group that scrolls, and header scopes (FR-40); nothing else differs.
    expect(html).toContain(
      '<div class="dl-table" role="group" tabindex="0" aria-label="Table: Name, Value">',
    );
    const unwrapped = html
      .replace(/^<div class="dl-table"[^>]*>/, '')
      .replace(/<\/div>\n$/, '\n')
      .replaceAll(' scope="col"', '');
    expect(unwrapped).toBe(plain);
  });

  it('turns column alignment into classes, since inline styles break a strict CSP', () => {
    const html = new MarkdownIt()
      .use(dialect)
      .render(md('| Left | Right |', '|:-----|------:|', '| a | 1 |'));
    expect(html).not.toContain('style=');
    expect(new MarkdownIt().render(md('| Left | Right |', '|:-----|------:|', '| a | 1 |'))).toContain(
      'style="text-align:right"',
    );
  });

  it('for any prose with no Dialect blocks, the output is the host output (property)', () => {
    const line = fc.constantFrom(
      '',
      'Plain words.',
      '# A heading',
      '- an item',
      '1. a numbered item',
      '> a quote',
      '`code`',
      '*emphasis* and **strong**',
      '[a link](https://example.com)',
      '[ref]: https://example.org',
      'See [ref].',
      '<span>raw</span>',
      '```js',
      '```',
      '~~~',
      '    indented',
      '***',
      'Setext',
      '===',
    );
    const plain = new MarkdownIt();
    const withDialect = new MarkdownIt().use(dialect);
    fc.assert(
      fc.property(fc.array(line, { maxLength: 30 }), (lines) => {
        const src = lines.join('\n') + '\n';
        expect(withDialect.render(src)).toBe(plain.render(src));
      }),
      { numRuns: 500 },
    );
  });

  it("keeps the author's other plugins and options for the prose", () => {
    const shout = (m: InstanceType<typeof MarkdownIt>): void => {
      m.core.ruler.push('shout', (state: StateCore) => {
        for (const t of state.tokens) {
          for (const c of t.children ?? []) if (c.type === 'text') c.content = c.content.toUpperCase();
        }
      });
    };
    const html = new MarkdownIt({ typographer: true })
      .use(shout)
      .use(dialect)
      .render(md('"quiet" words', '', '```tree', '- Root', '```'));
    expect(html).toContain('<p>“QUIET” WORDS</p>');
    expect(html).toContain('<dl-tree');
    expect(html).toContain('Root'); // titles are the core's, not the plugin's (ADR 005 amendment)
  });

  it('resolves reference links across Dialect blocks with one env', () => {
    const html = new MarkdownIt()
      .use(dialect)
      .render(md('See [the spec][s].', '', '```tree', '- Root', '```', '', '[s]: https://example.com'));
    expect(html).toContain('<a href="https://example.com">the spec</a>');
  });

  it('is applied once, however often it is used', () => {
    const m = new MarkdownIt().use(dialect).use(dialect);
    expect(m.render(md('```tree', '- Root', '```')).match(/<dl-tree/g)).toHaveLength(1);
  });

  it('leaves md.parse and md.renderInline alone', () => {
    const plain = new MarkdownIt();
    const m = new MarkdownIt().use(dialect);
    const src = md('```tree', '- Root', '```');
    expect(m.parse(src, {})).toEqual(plain.parse(src, {}));
    expect(m.renderInline('*x*')).toBe(plain.renderInline('*x*'));
  });
});

describe('diagnostics', () => {
  const broken = md('```animation for=nowhere', '1: A -> B', '```');

  it('are left in the env passed to render', () => {
    const env: DialectEnv = {};
    new MarkdownIt().use(dialect, { file: 'notes.md' }).render(broken, env);
    expect(env.dialect?.diagnostics.map((d) => d.code)).toContain('DL0502');
    expect(env.dialect?.proseFallback).toBe(false);
  });

  it('go to onDiagnostics after each render', () => {
    const seen: (readonly Diagnostic[])[] = [];
    const files: (string | undefined)[] = [];
    const m = new MarkdownIt().use(dialect, {
      file: 'notes.md',
      onDiagnostics: (d, result) => {
        seen.push(d);
        files.push(result.document.file);
      },
    });
    m.render(broken);
    m.render('Fine.\n');
    expect(seen.map((d) => d.map((x) => x.code))).toEqual([['DL0502'], []]);
    expect(files).toEqual(['notes.md', 'notes.md']); // for formatDiagnostics(d, file)
  });

  it('take compile options such as an id prefix', () => {
    const html = new MarkdownIt()
      .use(dialect, { idPrefix: 'n1' })
      .render(
        md('- 4.7 Topic', '', '```tree', '- 4.7 Topic', '```', '', ':::page 4.7 Topic', 'Body.', ':::'),
      );
    expect(html).toBe(
      compile(
        md('- 4.7 Topic', '', '```tree', '- 4.7 Topic', '```', '', ':::page 4.7 Topic', 'Body.', ':::'),
        { renderBlocks: (s) => new MarkdownIt().render(s) },
        { idPrefix: 'n1' },
      ).html,
    );
    expect(html).toContain('id="n1_');
  });
});

describe('URLs in prose (A1-15, ADR 005 host contract)', () => {
  const hostile = [
    'javascript:alert(1)',
    'JAVASCRIPT:alert(1)',
    'java\tscript:alert(1)',
    ' javascript:alert(1)',
    'javascript&colon;alert(1)',
    '&#106;avascript:alert(1)',
    'jav&#x09;ascript:alert(1)',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    'data:text/html,<script>alert(1)</script>',
    'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
  ];
  const m = new MarkdownIt().use(dialect);
  const inAPage = (link: string): string => md('```tree', '- Topic', '```', '', ':::page Topic', link, ':::');

  for (const url of hostile) {
    it(`never links ${JSON.stringify(url)}`, () => {
      for (const link of [`[x](${url})`, `![x](${url})`, `<${url}>`, `[x][r]\n\n[r]: ${url}`]) {
        for (const src of [link + '\n', inAPage(link)]) {
          const html = m.render(src);
          expect(html).not.toMatch(/(href|src)="\s*(javascript|vbscript|file|data:text)/i);
          expect(html).not.toMatch(/<script/i);
        }
      }
    });
  }

  it('keeps ordinary and image data URLs working', () => {
    const html = m.render(md('[ok](https://example.com) ![dot](data:image/png;base64,iVBORw0KGgo=)'));
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('src="data:image/png;base64,iVBORw0KGgo="');
  });

  it('refuses a validateLink that lets javascript: through', () => {
    const permissive = new MarkdownIt();
    permissive.validateLink = () => true;
    expect(() => permissive.use(dialect)).toThrow(/validateLink accepts javascript: URLs/);
  });

  it('refuses a validateLink that blocks only lowercase javascript: (A6-08)', () => {
    const lowercaseOnly = new MarkdownIt();
    lowercaseOnly.validateLink = (url) => !url.startsWith('javascript:');
    expect(() => lowercaseOnly.use(dialect)).toThrow(/validateLink/);
    const noVbscript = new MarkdownIt();
    const own = noVbscript.validateLink.bind(noVbscript);
    noVbscript.validateLink = (url) => url.startsWith('vbscript:') || own(url);
    expect(() => noVbscript.use(dialect)).toThrow(/validateLink/);
  });
});
