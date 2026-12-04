/**
 * Diagram SVG (WBS 5.3.1, FR-52, FR-56, D-088): a golden SVG of the reference sample, start-state
 * badges, escaping, and CSP-safe output.
 */
import { readFileSync } from 'node:fs';
import MarkdownIt from 'markdown-it';
import { describe, expect, it } from 'vitest';
import type { Block, DiagramBlock } from '../../src/ast.js';
import { compile, type MarkdownHost } from '../../src/compile.js';
import { layoutBus } from '../../src/diagram/bus.js';
import { buildGraph } from '../../src/diagram/graph.js';
import { parse } from '../../src/parse/document.js';
import { BADGE, badgeWidth, renderDiagramSvg } from '../../src/render/diagram.js';

const markdownIt = new MarkdownIt();
const host: MarkdownHost = { renderBlocks: (md) => markdownIt.render(md) };
const fixture = (name: string): string =>
  readFileSync(new URL(`../../../../demo/fixtures/${name}`, import.meta.url), 'utf8');

function diagramsIn(blocks: readonly Block[]): DiagramBlock[] {
  return blocks.flatMap((b) =>
    b.type === 'diagram' ? [b] : b.type === 'page' ? diagramsIn(b.children) : [],
  );
}

const svgOf = (html: string): string[] =>
  [...html.matchAll(/<svg class="dl-diagram-svg"[\s\S]*?<\/svg>/g)].map((m) => m[0]);

describe('diagram SVG: reference sample', () => {
  const html = compile(fixture('aqa-7517.md'), host).html;
  const [svg] = svgOf(html);

  it('matches the golden SVG', async () => {
    await expect(svg).toMatchFileSnapshot('../__snapshots__/svg/aqa-7517.svg');
  });

  it('shows the start state: a badge "0" on PC only (FR-56 acceptance)', () => {
    const badges = [
      ...(svg ?? '').matchAll(
        /<g class="dl-badge" data-badge="([^"]+)">[\s\S]*?<text[^>]*>([^<]*)<\/text><\/g>/g,
      ),
    ];
    expect(badges.map((m) => [m[1], m[2]])).toEqual([['pc', '0']]);
  });

  it('draws every element, wire, rail, tap and label, named by its caption', () => {
    const s = svg ?? '';
    expect(s.match(/class="dl-container"/g)).toHaveLength(1);
    expect(s.match(/class="dl-element"/g)).toHaveLength(6);
    expect(s.match(/class="dl-wire"/g)).toHaveLength(2);
    expect(s.match(/class="dl-bus-rail"/g)).toHaveLength(3);
    expect(s.match(/class="dl-bus-tap"/g)).toHaveLength(6);
    expect(s.match(/class="dl-junction"/g)).toHaveLength(6);
    expect(s.match(/class="dl-halo"/g)).toHaveLength(11);
    expect(s).toMatch(
      /role="img" aria-label="Diagram of CPU and Main Memory" aria-describedby="([^"]+)-text"/,
    );
    const id = /aria-describedby="([^"]+)-text"/.exec(s)?.[1] ?? '';
    expect(html).toContain(`<figcaption id="${id}-name">`);
    expect(html).toContain(`<div class="dl-diagram-text" id="${id}-text">`);
  });

  it('is CSP-safe: no inline styles, scripts, event handlers or foreign objects (D-041)', () => {
    for (const s of svgOf(html)) {
      expect(s).not.toMatch(/\sstyle=|<script|\son[a-z]+=|<foreignObject|href="(?!#)|xlink:/i);
    }
  });
});

describe('diagram SVG', () => {
  it('escapes author text in labels, titles, values and attributes (NFR-06)', () => {
    const src = [
      '```diagram id=x',
      'box "<b>CPU</b> & \'co\'": "A<script>"',
      'box "a very long name with <i>markup</i> that is cut short because it does not fit at all here"',
      'bus "<bus>": "A<script>" -> "a very long name with <i>markup</i> that is cut short because it does not fit at all here"',
      '```',
      '```animation for=x',
      'start: "A<script>" = "<img src=x>"',
      '1: "A<script>" -> "<b>CPU</b> & \'co\'"',
      '```',
    ].join('\n');
    const html = compile(src, host).html;
    const s = svgOf(html).join('');
    expect(s).not.toMatch(/<(b|i|script|img|bus)[\s>]/);
    expect(s).toContain('&lt;img src=x&gt;');
    expect(s).toContain('<title>');
  });

  it('gives each diagram its own marker ids', () => {
    const src = [
      '```diagram',
      'box A: B, C',
      'wire B -> C',
      '```',
      '',
      '```diagram',
      'box D: E, F',
      'wire E -> F',
      '```',
    ].join('\n');
    const ids = [...compile(src, host).html.matchAll(/<marker id="([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toHaveLength(4);
    expect(new Set(ids).size).toBe(4);
  });

  it('sizes a badge to its value in the mono face, with a minimum', () => {
    expect(badgeWidth('0')).toBe(BADGE.minWidth);
    expect(badgeWidth('LDA 25')).toBe(Math.ceil(6 * 0.632 * 12) + 2 * BADGE.pad);
  });

  it('draws an empty value as no badge (D-026)', () => {
    const d = diagramsIn(parse(fixture('aqa-7517.md')).blocks)[0] as DiagramBlock;
    const svg = renderDiagramSvg(layoutBus(buildGraph(d)), {
      id: 'd',
      label: 'n',
      values: new Map([
        ['pc', ''],
        ['mar', '7'],
      ]),
    });
    expect(svg.match(/class="dl-badge"/g)).toHaveLength(1);
    expect(svg).not.toContain('aria-describedby');
  });
});
