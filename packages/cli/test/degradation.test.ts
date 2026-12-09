/**
 * Graceful degradation (FR-04, WBS 7.3.2): every fixture, rendered by plain markdown-it with no
 * plugin (as GitHub or an editor's preview would), still shows every node title, page heading,
 * table cell and step line as visible text. The manual GitHub and Obsidian check is in the M6 audit.
 */
import { readdirSync, readFileSync } from 'node:fs';
import MarkdownIt from 'markdown-it';
import { describe, expect, it } from 'vitest';

const dir = new URL('../../../demo/fixtures/', import.meta.url);
const fixtures = readdirSync(dir).filter((f) => f.endsWith('.md'));
const plain = new MarkdownIt();

/** What a reader sees: tags removed, entities decoded, Markdown markers and spacing ignored. */
const visible = (html: string): string =>
  flat(
    html
      .replace(/<[^>]*>/g, ' ')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&'),
  );
const flat = (s: string): string =>
  s
    .replace(/[*_`\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** The text a reader must still find, taken from the source: [what, text]. */
function expected(source: string): [string, string][] {
  const out: [string, string][] = [];
  let fence: { marker: string; kind: string } | undefined;
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim();
    if (fence) {
      if (line.startsWith(fence.marker) && line.slice(fence.marker.length).trim() === '') fence = undefined;
      else if (line && fence.kind === 'tree') out.push(['node title', line.replace(/^[-*+]\s+/, '')]);
      else if (line && fence.kind === 'animation') out.push(['step line', line]);
      continue;
    }
    const open = /^(`{3,}|~{3,})\s*(\w*)/.exec(line);
    if (open) {
      fence = { marker: open[1] as string, kind: open[2] as string };
      continue;
    }
    const page = /^:{3,}\s*page\s+(.+)$/.exec(line);
    if (page) out.push(['page heading', (page[1] as string).replace(/\s*\{[^}]*\}\s*$/, '')]);
    if (/^\|.*\|$/.test(line) && !/^\|[\s:|-]+\|$/.test(line))
      for (const cell of line.slice(1, -1).split('|')) if (cell.trim()) out.push(['table cell', cell.trim()]);
  }
  return out;
}

describe('every fixture reads as plain Markdown (FR-04)', () => {
  it('finds the fixtures and something to check in the reference sample', () => {
    expect(fixtures).toContain('aqa-7517.md');
    const kinds = new Set(expected(readFileSync(new URL('aqa-7517.md', dir), 'utf8')).map(([k]) => k));
    expect([...kinds].sort()).toEqual(['node title', 'page heading', 'step line', 'table cell']);
  });

  it('would notice a viewer that hides code blocks (control)', () => {
    const hiding = new MarkdownIt();
    hiding.renderer.rules['fence'] = () => '';
    const source = readFileSync(new URL('aqa-7517.md', dir), 'utf8');
    const text = visible(hiding.render(source));
    const missing = expected(source).filter(([, t]) => !text.includes(flat(t)));
    expect(missing.map(([k]) => k)).toContain('node title');
    expect(missing.map(([k]) => k)).toContain('step line');
  });

  for (const name of fixtures) {
    it(name, () => {
      const source = readFileSync(new URL(name, dir), 'utf8');
      const text = visible(plain.render(source));
      const missing = expected(source).filter(([, t]) => !text.includes(flat(t)));
      expect(missing).toEqual([]);
    });
  }
});
