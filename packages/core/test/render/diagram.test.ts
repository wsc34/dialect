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
import { MONO_ADVANCE, UNITS_PER_EM } from '../../src/diagram/font-metrics.js';
import { BADGE, badgeWidth, MONO_EM } from '../../src/runtime/badge.js';
import { renderDiagramSvg } from '../../src/render/diagram.js';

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

/** Text as assistive technology reads it: hidden value slots left out, tags removed. */
const readable = (html: string): string =>
  html
    .replace(/<span [^>]*\bhidden>[^<]*<span class="dl-value"><\/span>\)<\/span>/g, '')
    .replace(/<[^>]+>/g, '');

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
    expect(html).toContain(`<p class="dl-diagram-text" id="${id}-text" aria-hidden="true">`);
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

  it("cuts a long value to its element's width, keeping the full value as a title (A4-02)", () => {
    const src = [
      '```diagram id=x',
      'box CPU: PC',
      '```',
      '```animation for=x',
      'start: PC = "a very long value that is wider than its box"',
      '1: PC -> CPU',
      '```',
    ].join('\n');
    const s = svgOf(compile(src, host).html).join('');
    const badge =
      /<g class="dl-badge"[^>]*><title>([^<]*)<\/title><rect x="([\d.-]+)"[^>]*width="([\d.]+)"[\s\S]*?<text[^>]*>([^<]*)<\/text>/.exec(
        s,
      );
    expect(badge?.[1]).toBe('a very long value that is wider than its box');
    expect(badge?.[4]).toMatch(/…$/);
    expect(Number(badge?.[2])).toBeGreaterThanOrEqual(0);
    const pc = /<g class="dl-element[^"]*" data-element="pc"><rect x="([\d.]+)"[^>]*width="([\d.]+)"/.exec(s);
    expect(Number(badge?.[3])).toBeLessThanOrEqual(Number(pc?.[2]));
  });

  it('sizes a badge to its value in the mono face, with a minimum', () => {
    expect(MONO_EM).toBe(MONO_ADVANCE / UNITS_PER_EM); // the runtime's copy of the generated metric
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

describe('diagram text alternative (WBS 5.3.2, FR-55)', () => {
  const REFERENCE =
    'Elements: CPU, containing CU, PC (value 0), MAR, MDR and CIR; Main Memory. Connections: wire from PC to MAR; wire from MDR to CIR; address bus from MAR to Main Memory; data bus between MDR and Main Memory; control bus between CU and Main Memory.';

  it('describes the reference sample in sentences, with its start values', () => {
    const html = compile(fixture('aqa-7517.md'), host).html;
    const p = /<p class="dl-diagram-text" id="([^"]+)" aria-hidden="true">([\s\S]*?)<\/p>/.exec(html);
    expect(readable(p?.[2] ?? '')).toBe(REFERENCE);
    expect(html).toContain(`aria-describedby="${p?.[1] ?? ''}"`);
  });

  it('nests containment in brackets and puts values where the player can update them', () => {
    const src = [
      '```diagram',
      'box CPU: Regs, ALU',
      'box Regs: R0, R1',
      'wire R0 <- ALU',
      '```',
      '```animation',
      'start: R1 = 7',
      '1: R1 -> ALU',
      '```',
    ].join('\n');
    const html = compile(
      src.replace('```animation', '```animation for=x').replace('```diagram', '```diagram id=x'),
      host,
    ).html;
    const p = /<p class="dl-diagram-text"[^>]*>([\s\S]*?)<\/p>/.exec(html)?.[1] ?? '';
    expect(readable(p)).toBe(
      'Elements: CPU, containing Regs (containing R0 and R1 (value 7)) and ALU. Connections: wire from ALU to R0.',
    );
    expect(p).toContain(
      '<span class="dl-value-of" data-element="r1"> (value <span class="dl-value">7</span>)</span>',
    );
    // Every name of an animated diagram is marked for the player; nothing empty is emitted,
    // since a description reads hidden text too.
    expect(p).toContain('<span class="dl-name" data-element="alu">ALU</span>');
    expect(p).not.toContain('hidden');
  });
});

describe('diagram SVG: reserved syntax (WBS 5.4.2, FR-54, FR-57)', () => {
  const draw = (lines: string[], info = 'id=d'): { svg: string[]; codes: string[] } => {
    const r = compile(['```diagram ' + info, ...lines, '```', ''].join('\n'), host);
    return { svg: svgOf(r.html), codes: r.diagnostics.map((d) => d.code) };
  };
  const plain = draw([
    'box CPU: PC, MAR',
    'box Main Memory',
    'wire PC -> MAR',
    'bus data: MAR <-> Main Memory',
  ]);

  it('draws `layout=tree` and `layout=grid` exactly as `bus` (DL0408)', () => {
    for (const layout of ['tree', 'grid']) {
      const r = draw(
        ['box CPU: PC, MAR', 'box Main Memory', 'wire PC -> MAR', 'bus data: MAR <-> Main Memory'],
        `id=d layout=${layout}`,
      );
      expect(r.codes).toEqual(['DL0408']);
      expect(r.svg).toEqual(plain.svg);
    }
  });

  it('ignores manual placement (DL0409) and draws addressed memory as the element (DL0410)', () => {
    const r = draw([
      'box CPU: PC, MAR',
      'box Main Memory',
      'at PC: row 1, col 2',
      'wire PC -> MAR',
      'bus data: MAR <-> Main Memory[0]',
    ]);
    expect(r.codes).toEqual(['DL0409', 'DL0410']);
    expect(r.svg).toEqual(plain.svg);
    expect(plain.svg).toHaveLength(1);
  });
});
