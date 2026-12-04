/**
 * Flow template (WBS 5.4.1, FR-53, ADR 003, D-091). Every layout is checked against the rules a
 * reader relies on: elements never overlap, every line is made of straight horizontal and
 * vertical pieces, starts and ends on the right and left edges of its own elements, runs through
 * no element, never runs along another line, and points the way it was declared.
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { DiagramLayout, Point, Segment } from '../../src/ast.js';
import { FLOW, flowDrawable, layoutFlow, type FlowOptions } from '../../src/diagram/flow.js';
import { buildGraph, type DiagramGraph } from '../../src/diagram/graph.js';
import { PLACE } from '../../src/diagram/place.js';
import { parseDiagram } from '../../src/parse/diagram.js';
import { BADGE, badgeText, badgeWidth } from '../../src/render/diagram.js';
import { scan, type FenceNode } from '../../src/scan.js';

const EPS = 0.5;

const parsed = (body: string[]) => {
  const fence = scan(['```diagram layout=flow', ...body, '```', ''].join('\n')).children[0] as FenceNode;
  return parseDiagram(fence, 0);
};
const graphOf = (body: string[]): DiagramGraph => buildGraph(parsed(body).block);

interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
type Piece = readonly [Point, Point];
const pieces = (s: Segment): Piece[] => s.points.slice(1).map((p, i) => [s.points[i] as Point, p] as const);
const through = ([a, b]: Piece, r: Rect): boolean =>
  Math.max(a.x, b.x) > r.x + EPS &&
  Math.min(a.x, b.x) < r.x + r.width - EPS &&
  Math.max(a.y, b.y) > r.y + EPS &&
  Math.min(a.y, b.y) < r.y + r.height - EPS;
const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const onSide = (p: Point, r: Rect): 'left' | 'right' | undefined => {
  if (p.y < r.y - EPS || p.y > r.y + r.height + EPS) return undefined;
  if (Math.abs(p.x - r.x) < EPS) return 'left';
  if (Math.abs(p.x - r.x - r.width) < EPS) return 'right';
  return undefined;
};
const alongside = ([a, b]: Piece, [c, d]: Piece): boolean => {
  const h1 = a.y === b.y;
  const h2 = c.y === d.y;
  if (h1 !== h2) return false;
  const [p, q, r, s] = h1 ? [a.x, b.x, c.x, d.x] : [a.y, b.y, c.y, d.y];
  const across = h1 ? Math.abs(a.y - c.y) : Math.abs(a.x - c.x);
  const overlap = Math.min(Math.max(p, q), Math.max(r, s)) - Math.max(Math.min(p, q), Math.min(r, s));
  return across < PLACE.lane / 2 && overlap > EPS;
};

/** Every rule a flow layout must keep; returns the broken ones. */
function problems(graph: DiagramGraph, layout: DiagramLayout): string[] {
  const out: string[] = [];
  const boxes = Object.entries(layout.elements);
  boxes.forEach(([a, ra], i) => {
    if (ra.x < 0 || ra.y < 0 || ra.x + ra.width > layout.width || ra.y + ra.height > layout.height)
      out.push(`${a} outside the drawing`);
    for (const [b, rb] of boxes.slice(i + 1)) if (overlaps(ra, rb)) out.push(`${a} overlaps ${b}`);
  });
  const all = layout.segments.flatMap((s) => pieces(s).map((p) => ({ s, p })));
  // A value badge at its widest (A4-02): inside the drawing, and on no line but its element's own.
  for (const [k, r] of boxes) {
    const w = badgeWidth(badgeText('x'.repeat(80), r.width));
    const right = r.x + r.width + BADGE.overhang;
    const [top, bottom] = [r.y - BADGE.height / 2, r.y + BADGE.height / 2];
    if (right - w < 0 || top < 0 || right > layout.width) out.push(`badge of ${k} leaves the drawing`);
    for (const { s, p } of all) {
      const link = graph.links.find((l) => l.id === s.link);
      if (link && (link.from === k || link.to === k)) continue;
      const [a, c] = p;
      const hit =
        Math.max(a.x, c.x) >= right - w - 1 &&
        Math.min(a.x, c.x) <= right + 1 &&
        Math.max(a.y, c.y) >= top - 1 &&
        Math.min(a.y, c.y) <= bottom + 1;
      if (hit) out.push(`badge of ${k} covers ${s.id}`);
    }
  }
  for (const link of graph.links) {
    const s = layout.segments.find((x) => x.link === link.id);
    if (!s) {
      out.push(`${link.id} not drawn`);
      continue;
    }
    if (s.kind !== 'wire') out.push(`${link.id} drawn as ${s.kind}`);
    const first = s.points[0] as Point;
    const last = s.points.at(-1) as Point;
    const from = layout.elements[link.from] as Rect;
    const to = layout.elements[link.to] as Rect;
    const a = onSide(first, from);
    const b = onSide(last, to);
    if (!a || !b) out.push(`${link.id} does not run from ${link.from} to ${link.to}`);
    // Ends point along the line out of the box: right edge leaves rightwards, left edge leftwards.
    else if (a === b) out.push(`${link.id} leaves and enters on the same side`);
    if (Boolean(s.arrowStart) !== link.bidirectional || !s.arrowEnd) out.push(`${link.id} arrowheads`);
    for (const [p, q] of pieces(s)) {
      if (p.x !== q.x && p.y !== q.y) out.push(`${link.id} has a slanted piece`);
      for (const pt of [p, q])
        if (pt.x < 0 || pt.y < 0 || pt.x > layout.width || pt.y > layout.height)
          out.push(`${link.id} outside the drawing`);
      for (const [k, r] of boxes) if (through([p, q], r)) out.push(`${link.id} runs through ${k}`);
    }
  }
  all.forEach(({ s, p }, i) => {
    for (const { s: t, p: q } of all.slice(i + 1))
      if (s !== t && alongside(p, q)) out.push(`${s.link} runs along ${t.link}`);
  });
  return [...new Set(out)];
}

const NETWORK = [
  'box Client',
  'box Router A',
  'box Router B',
  'box Router C',
  'box Server',
  'wire Client <-> Router A',
  'wire Router A <-> Router B',
  'wire Router A <-> Router C',
  'wire Router B <-> Server',
  'wire Router C <-> Server',
];

describe('flow template (WBS 5.4.1, FR-53)', () => {
  it('lays the network out in layers, left to right, symmetric about the middle', () => {
    const g = graphOf(NETWORK);
    const l = layoutFlow(g);
    expect(problems(g, l)).toEqual([]);
    const e = l.elements;
    const box = (k: string) => e[k] as NonNullable<(typeof e)[string]>;
    const mid = (k: string) => box(k).y + box(k).height / 2;
    // Layers: Client | Router A | Router B over Router C | Server.
    expect(box('client').x).toBeLessThan(box('router a').x);
    expect(box('router b').x).toBe(box('router c').x);
    expect(box('router a').x + box('router a').width).toBeLessThan(box('router b').x);
    expect(box('router b').x + box('router b').width).toBeLessThan(box('server').x);
    expect(box('router b').y + box('router b').height).toBeLessThanOrEqual(box('router c').y - FLOW.stackGap);
    expect(mid('client')).toBe(mid('router a'));
    expect(mid('server')).toBe(mid('router a'));
    expect(mid('router a') - mid('router b')).toBe(mid('router c') - mid('router a'));
    // Client to Router A is a straight line; the others turn once.
    expect(l.segments.find((s) => s.link === 'w0')?.points).toHaveLength(2);
    for (const id of ['w1', 'w2', 'w3', 'w4'])
      expect(l.segments.find((s) => s.link === id)?.points, id).toHaveLength(4);
  });

  it('runs a long connection between the boxes of the layers it passes', () => {
    const g = graphOf([
      'box Source code',
      'box Lexical analysis',
      'box Syntax analysis',
      'box Symbol table',
      'box Code generation',
      'wire Source code -> Lexical analysis',
      'wire Lexical analysis -> Syntax analysis',
      'wire Syntax analysis -> Code generation',
      'wire Lexical analysis -> Symbol table',
      'wire Symbol table -> Code generation',
      'wire Source code -> Code generation',
    ]);
    const l = layoutFlow(g);
    expect(problems(g, l)).toEqual([]);
    // Source code to Code generation crosses three layers without touching their boxes.
    expect(l.segments.find((s) => s.link === 'w5')?.points.length).toBeGreaterThan(2);
  });

  it('turns a cycle round for layering, but draws each connection its own way', () => {
    const g = graphOf([
      'box Fetch',
      'box Decode',
      'box Execute',
      'wire Fetch -> Decode',
      'wire Decode -> Execute',
      'wire Execute -> Fetch',
    ]);
    const l = layoutFlow(g);
    expect(problems(g, l)).toEqual([]);
    const back = l.segments.find((s) => s.link === 'w2') as Segment;
    const fetch = l.elements['fetch'] as Rect;
    const execute = l.elements['execute'] as Rect;
    expect(fetch.x).toBeLessThan(execute.x);
    // From Execute's left edge, back to Fetch's right edge, with its arrowhead at Fetch.
    expect(onSide(back.points[0] as Point, execute)).toBe('left');
    expect(onSide(back.points.at(-1) as Point, fetch)).toBe('right');
    expect(back.arrowEnd).toBe(true);
    expect(back.arrowStart).toBeUndefined();
  });

  it('draws bus links as wires (DL0413)', () => {
    const r = parsed(['box CPU', 'box Memory', 'bus data: CPU <-> Memory']);
    expect(r.diagnostics.map((d) => d.code)).toEqual(['DL0413']);
    const g = buildGraph(r.block);
    const l = layoutFlow(g);
    expect(problems(g, l)).toEqual([]);
    expect(l.segments.map((s) => [s.link, s.kind])).toEqual([['b0.0', 'wire']]);
    expect(l.labels).toEqual([]);
    expect(l.junctions).toEqual([]);
  });

  it('spreads many connections along an edge, each with room for its arrowhead', () => {
    const body = [
      'box Input',
      'box Output',
      ...['A', 'B', 'C', 'D'].flatMap((n) => [`box ${n}`, `wire Input -> ${n}`, `wire ${n} -> Output`]),
    ];
    const g = graphOf([...body, 'wire Input -> Output']);
    const l = layoutFlow(g);
    expect(problems(g, l)).toEqual([]);
    const ends = l.segments
      .map((s) => s.points.at(-1) as Point)
      .filter((p) => onSide(p, l.elements['output'] as Rect));
    const ys = ends.map((p) => p.y).sort((a, b) => a - b);
    expect(ys).toHaveLength(5);
    for (let i = 1; i < ys.length; i++)
      expect((ys[i] as number) - (ys[i - 1] as number)).toBeGreaterThanOrEqual(FLOW.port - 1);
  });

  it('wraps long labels as components do (FR-58)', () => {
    const g = graphOf([
      'box A very long name for the first stage of a pipeline',
      'box Next',
      'wire A very long name for the first stage of a pipeline -> Next',
    ]);
    const l = layoutFlow(g);
    expect(problems(g, l)).toEqual([]);
    const first = Object.values(l.elements)[0];
    expect(first?.lines.length).toBe(2);
    expect(first?.width).toBeLessThanOrEqual(PLACE.maxLabel + 2 * PLACE.labelPad);
  });

  it('draws only flat diagrams: containers are shown as lists (DL0415, D-091)', () => {
    const r = parsed(['box CPU: PC, MAR', 'wire PC -> MAR']);
    expect(r.diagnostics.map((d) => [d.code, d.severity])).toEqual([['DL0415', 'info']]);
    expect(flowDrawable(buildGraph(r.block))).toBe(false);
    expect(flowDrawable(graphOf(NETWORK))).toBe(true);
  });

  it('keeps every rule for any flat diagram, and is deterministic (property, NFR-09)', () => {
    const name = fc.constantFrom('A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'Router with a long name');
    const dir = fc.constantFrom('->', '<-', '<->');
    const spec = fc.record({
      names: fc.uniqueArray(name, { minLength: 1, maxLength: 9 }),
      wires: fc.array(fc.tuple(fc.nat(8), dir, fc.nat(8)), { maxLength: 14 }),
      bus: fc.array(fc.tuple(fc.nat(8), dir, fc.nat(8)), { maxLength: 3 }),
      systemFonts: fc.boolean(),
    });
    let turned = 0;
    let long = 0;
    fc.assert(
      fc.property(spec, ({ names, wires, bus, systemFonts }) => {
        const pick = (i: number): string => names[i % names.length] as string;
        const body = [
          ...names.map((n) => `box ${n}`),
          ...wires.map(([a, d, b]) => `wire ${pick(a)} ${d} ${pick(b)}`),
          ...bus.map(([a, d, b]) => `bus data: ${pick(a)} ${d} ${pick(b)}`),
        ];
        const g = graphOf(body);
        const options: FlowOptions = { systemFonts };
        const l = layoutFlow(g, options);
        expect(problems(g, l)).toEqual([]);
        expect(layoutFlow(graphOf(body), options)).toEqual(l);
        if (l.segments.some((s) => s.points.length > 2)) turned++;
        if (l.segments.some((s) => s.points.length > 4)) long++;
      }),
      { numRuns: 300 },
    );
    // The generator reaches the interesting cases.
    expect(turned).toBeGreaterThan(100);
    expect(long).toBeGreaterThan(30);
  });
});
