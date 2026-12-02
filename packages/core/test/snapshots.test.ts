/**
 * AST and HTML snapshots of every fixture (Definition of Done item 2; M1 audit A1-10), and
 * determinism over every fixture (NFR-09): each is parsed and compiled twice here, and the
 * committed snapshots are compared again in fresh CI processes on two Node versions.
 */
import { readdirSync, readFileSync } from 'node:fs';
import MarkdownIt from 'markdown-it';
import { describe, expect, it } from 'vitest';
import { compile, type MarkdownHost } from '../src/compile.js';
import { parse } from '../src/parse/document.js';

const markdownIt = new MarkdownIt();
const host: MarkdownHost = { renderBlocks: (md) => markdownIt.render(md) };
const fixtures = new URL('../../../demo/fixtures/', import.meta.url);
const names = readdirSync(fixtures)
  .filter((n) => n.endsWith('.md'))
  .sort();
const source = (name: string) => readFileSync(new URL(name, fixtures), 'utf8');
const base = (name: string) => name.replace(/\.md$/, '');

describe.each(names)('%s', (name) => {
  it('has a stable AST', async () => {
    const ast = JSON.stringify(parse(source(name), { file: name }), null, 2) + '\n';
    expect(JSON.stringify(parse(source(name), { file: name }), null, 2) + '\n').toBe(ast);
    await expect(ast).toMatchFileSnapshot(`__snapshots__/ast/${base(name)}.json`);
  });

  it('has stable HTML (NFR-09)', async () => {
    const html = compile(source(name), host, { file: name }).html;
    expect(compile(source(name), host, { file: name }).html).toBe(html);
    await expect(html).toMatchFileSnapshot(`__snapshots__/html/${base(name)}.html`);
  });
});
