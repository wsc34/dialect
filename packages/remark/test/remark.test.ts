/**
 * The remark adapter (WBS 7.1.2; FR-01, FR-82; ADR 005; A1-15).
 */
import { readdirSync, readFileSync } from 'node:fs';
import MarkdownIt from 'markdown-it';
import { describe, expect, it } from 'vitest';
import { compile } from '@dialect-md/core';
import { dialect, remarkHost, safeUrl } from '../src/index.js';

const fixtures = new URL('../../../demo/fixtures/', import.meta.url);
const names = readdirSync(fixtures)
  .filter((n) => n.endsWith('.md'))
  .sort();
const source = (name: string): string => readFileSync(new URL(name, fixtures), 'utf8');
const md = (...lines: string[]): string => lines.join('\n') + '\n';
const viaMarkdownIt = (src: string, file?: string): string =>
  compile(src, { renderBlocks: (m) => new MarkdownIt().render(m) }, file === undefined ? {} : { file }).html;

/** Every tree, diagram and animation element, as written (they never nest in themselves). */
const dialectParts = (html: string): string[] =>
  [...html.matchAll(/<dl-(tree|diagram|animation)\b[\s\S]*?<\/dl-\1>/g)].map((m) => m[0]);

describe('every gallery fixture (FR-82)', () => {
  it.each(names)(
    '%s: the Dialect parts are what markdown-it gives, and the prose is one pass',
    async (name) => {
      const result = dialect(source(name), { file: name });
      expect(result.proseFallback).toBe(false);
      expect(dialectParts(result.html)).toEqual(dialectParts(viaMarkdownIt(source(name), name)));
      expect(dialect(source(name), { file: name }).html).toBe(result.html); // stable (NFR-09)
      await expect(result.html).toMatchFileSnapshot(`__snapshots__/${name.replace(/\.md$/, '.html')}`);
    },
  );
});

describe('GFM through remark (FR-01)', () => {
  it('renders tables, strikethrough, task lists and autolinks', () => {
    const { html } = dialect(
      md(
        '| A | B |',
        '|---|---|',
        '| 1 | 2 |',
        '',
        '~~old~~ www.example.com',
        '',
        '- [x] done',
        '- [ ] to do',
      ),
    );
    expect(html).toContain('<div class="dl-table"'); // the FR-40 enhancement, as with markdown-it
    expect(html).toContain('<del>old</del>');
    expect(html).toContain('<a href="http://www.example.com">www.example.com</a>');
    expect(html).toMatch(/<input type="checkbox" checked disabled>\s*done/);
  });

  it('resolves reference links across Dialect blocks (one prose pass)', () => {
    const { html } = dialect(
      md('See [the spec][s].', '', '```tree', '- Root', '```', '', '[s]: https://example.com'),
    );
    expect(html).toContain('<a href="https://example.com">the spec</a>');
  });
});

describe('the author’s plugins', () => {
  it('apply to the prose, remark before rehype', () => {
    const shout = () => (tree: { children?: unknown[]; type: string; value?: string }) => {
      const stack = [tree];
      while (stack.length) {
        const n = stack.pop() as { children?: unknown[]; type: string; value?: string };
        if (n.type === 'text' && n.value) n.value = n.value.toUpperCase();
        stack.push(...((n.children ?? []) as (typeof n)[]));
      }
    };
    const mark = () => (tree: { children: { type: string; tagName?: string; properties?: object }[] }) => {
      for (const n of tree.children)
        if (n.type === 'element' && n.tagName === 'p') n.properties = { className: ['marked'] };
    };
    const { html } = dialect(md('quiet words', '', '```tree', '- Root', '```'), {
      remarkPlugins: [shout],
      rehypePlugins: [mark],
    });
    expect(html).toContain('<p class="marked">QUIET WORDS</p>');
    expect(html).toContain('>Root<'); // titles are the core's (ADR 005 amendment)
  });
});

describe('the host contract (A1-15, ADR 005)', () => {
  it('drops raw HTML unless the author opts in (D-016)', () => {
    const src = md('Text with <b>bold</b> and', '', '<div onclick="x()">block</div>');
    expect(dialect(src).html).not.toMatch(/<b>|<div onclick/);
    expect(dialect(src, { allowDangerousHtml: true }).html).toContain('<b>bold</b>');
  });

  const hostile = [
    'javascript:alert(1)',
    'JAVASCRIPT:alert(1)',
    'java%09script:alert(1)',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    'data:text/html,<script>alert(1)</script>',
    'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
  ];
  const inAPage = (link: string): string => md('```tree', '- Topic', '```', '', ':::page Topic', link, ':::');
  for (const url of hostile) {
    it(`never links ${JSON.stringify(url)}`, () => {
      for (const link of [`[x](${url})`, `![x](${url})`, `<${url}>`, `[x][r]\n\n[r]: ${url}`]) {
        for (const src of [link + '\n', inAPage(link)]) {
          const { html } = dialect(src);
          expect(html).not.toMatch(/(href|src)="\s*(javascript|vbscript|file|data:text)/i);
          expect(html).not.toMatch(/<script/i);
        }
      }
    });
  }

  it('filters URLs after every author plugin', () => {
    const sneaky = () => (tree: { children: { type: string; properties?: Record<string, unknown> }[] }) => {
      for (const n of tree.children)
        if (n.type === 'element') n.properties = { href: 'JaVa\tScRiPt:alert(1)' };
    };
    const { html } = dialect('A paragraph.\n', { rehypePlugins: [sneaky] });
    expect(html).not.toMatch(/javascript/i);
  });

  it('filters every URL property a plugin could add, and drops srcDoc (A6-09)', () => {
    const sneaky = () => (tree: { children: { type: string; properties?: Record<string, unknown> }[] }) => {
      for (const n of tree.children)
        if (n.type === 'element')
          n.properties = {
            data: 'javascript:alert(1)',
            ping: 'javascript:x',
            background: 'javascript:x',
            longDesc: 'vbscript:x',
            srcDoc: '<script>alert(1)</script>',
            title: 'kept',
          };
    };
    const { html } = dialect('A paragraph.\n', { rehypePlugins: [sneaky] });
    expect(html).not.toMatch(/script/i);
    expect(html).toContain('title="kept"');
  });

  it('keeps ordinary links and image data URLs', () => {
    const { html } = dialect(md('[ok](https://example.com) ![dot](data:image/png;base64,iVBORw0KGgo=)'));
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('src="data:image/png;base64,iVBORw0KGgo="');
  });

  it('safeUrl ignores case, whitespace and control characters in the scheme', () => {
    for (const bad of [
      'javascript:x',
      ' JavaScript:x',
      'java\nscript:x',
      'java\u0000script:x',
      'data:text/html,x',
    ])
      expect(safeUrl(bad), bad).toBe(false);
    for (const good of [
      'https://a.b',
      '/rel',
      '#id',
      'mailto:a@b.c',
      'data:image/webp;base64,AA',
      'javascript-notes.html',
    ])
      expect(safeUrl(good), good).toBe(true);
  });
});

describe('the host on its own', () => {
  it('renders block Markdown for the core', () => {
    expect(remarkHost().renderBlocks('*hi*\n')).toBe('<p><em>hi</em></p>');
  });
});
