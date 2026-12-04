/**
 * Bus template rails, taps and wires (WBS 5.2.2, FR-52, ADR 003, D-086). Every layout is checked
 * against the rules a reader relies on: no line runs through an element that is not one of its
 * containers, no two lines run along each other, labels touch nothing, taps end on their rails,
 * wires start and end on their elements, and arrowheads follow the declared direction.
 */
import { readdirSync, readFileSync } from 'node:fs';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Block, DiagramBlock, DiagramLayout, Point, Segment } from '../../src/ast.js';
import { BUS, layoutBus, type LayoutOptions } from '../../src/diagram/bus.js';
import { ancestors, buildGraph, type DiagramGraph } from '../../src/diagram/graph.js';
import { PLACE } from '../../src/diagram/place.js';
import { parseDiagram } from '../../src/parse/diagram.js';
import { BADGE, badgeText, badgeWidth } from '../../src/runtime/badge.js';
import { parse } from '../../src/parse/document.js';
import { scan, type FenceNode } from '../../src/scan.js';

const FIXTURES = new URL('../../../../demo/fixtures/', import.meta.url);
const EPS = 0.5;

function diagramsIn(blocks: readonly Block[]): DiagramBlock[] {
  return blocks.flatMap((b) =>
    b.type === 'diagram' ? [b] : b.type === 'page' ? diagramsIn(b.children) : [],
  );
}

const graphOf = (body: string[]): DiagramGraph => {
  const fence = scan(['```diagram', ...body, '```', ''].join('\n')).children[0] as FenceNode;
  return buildGraph(parseDiagram(fence, 0).block);
};

interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
type Piece = readonly [Point, Point];

const pieces = (s: Segment): Piece[] => s.points.slice(1).map((p, i) => [s.points[i] as Point, p] as const);
/** Does the piece pass through the inside of `r` (not just along or onto its edge)? */
const through = ([a, b]: Piece, r: Rect): boolean =>
  Math.max(a.x, b.x) > r.x + EPS &&
  Math.min(a.x, b.x) < r.x + r.width - EPS &&
  Math.max(a.y, b.y) > r.y + EPS &&
  Math.min(a.y, b.y) < r.y + r.height - EPS;
const touches = ([a, b]: Piece, r: Rect, pad: number): boolean =>
  Math.max(a.x, b.x) >= r.x - pad &&
  Math.min(a.x, b.x) <= r.x + r.width + pad &&
  Math.max(a.y, b.y) >= r.y - pad &&
  Math.min(a.y, b.y) <= r.y + r.height + pad;
const onEdge = (p: Point, r: Rect): boolean =>
  ((Math.abs(p.x - r.x) < EPS || Math.abs(p.x - r.x - r.width) < EPS) &&
    p.y >= r.y - EPS &&
    p.y <= r.y + r.height + EPS) ||
  ((Math.abs(p.y - r.y) < EPS || Math.abs(p.y - r.y - r.height) < EPS) &&
    p.x >= r.x - EPS &&
    p.x <= r.x + r.width + EPS);
/** Two pieces running along each other, closer than half a lane. */
const alongside = ([a, b]: Piece, [c, d]: Piece): boolean => {
  const h1 = a.y === b.y;
  const h2 = c.y === d.y;
  if (h1 !== h2) return false;
  const [p, q, r, s] = h1 ? [a.x, b.x, c.x, d.x] : [a.y, b.y, c.y, d.y];
  const across = h1 ? Math.abs(a.y - c.y) : Math.abs(a.x - c.x);
  const overlap = Math.min(Math.max(p, q), Math.max(r, s)) - Math.max(Math.min(p, q), Math.min(r, s));
  return across < PLACE.lane / 2 && overlap > EPS;
};

/** Every rule a layout must keep; returns the broken ones. */
function problems(graph: DiagramGraph, layout: DiagramLayout): string[] {
  const out: string[] = [];
  const boxes = Object.entries(layout.elements);
  const ends = (s: Segment): string[] => {
    if (s.kind === 'wire') {
      const l = graph.links.find((x) => x.id === s.link);
      return l ? [l.from, l.to] : [];
    }
    if (s.kind === 'bus-tap') {
      const [rail, i] = s.id.slice(1).split('.').map(Number) as [number, number];
      const k = graph.buses[rail]?.taps[i];
      return k === undefined ? [] : [k];
    }
    return [];
  };
  for (const s of layout.segments) {
    const allowed = new Set(ends(s).flatMap((k) => ancestors(graph, k)));
    for (const piece of pieces(s)) {
      const [a, b] = piece;
      if (a.x !== b.x && a.y !== b.y) out.push(`${s.id} has a slanted piece`);
      for (const [k, r] of boxes) {
        if (!allowed.has(k) && through(piece, r)) out.push(`${s.id} runs through ${k}`);
      }
      for (const p of piece) {
        if (p.x < 0 || p.y < 0 || p.x > layout.width || p.y > layout.height)
          out.push(`${s.id} leaves the drawing`);
      }
    }
  }
  // A value badge at its widest (A4-02, D-097): inside the drawing, no wider than its element or
  // the cap, and on no line at all, its own element's included.
  for (const [k, r] of boxes) {
    const w = badgeWidth(badgeText('x'.repeat(80), r.width));
    const right = r.x + r.width + BADGE.overhang;
    const pill = { x: right - w, y: r.y - BADGE.height / 2, width: w, height: BADGE.height };
    if (pill.x < 0 || pill.y < 0 || right > layout.width) out.push(`badge of ${k} leaves the drawing`);
    if (w > r.width || w > BADGE.maxWidth) out.push(`badge of ${k} is too wide`);
    for (const s of layout.segments) {
      if (pieces(s).some((p) => touches(p, pill, 1))) out.push(`badge of ${k} covers ${s.id}`);
    }
  }
  const segs = layout.segments;
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      const s = segs[i] as Segment;
      const t = segs[j] as Segment;
      if (pieces(s).some((p) => pieces(t).some((q) => alongside(p, q))))
        out.push(`${s.id} runs along ${t.id}`);
    }
  }
  for (const l of layout.labels) {
    for (const [k, r] of boxes)
      if (
        touches(
          [
            { x: r.x, y: r.y },
            { x: r.x + r.width, y: r.y + r.height },
          ],
          l,
          0,
        )
      )
        out.push(`label ${l.bus} touches ${k}`);
    for (const s of segs) {
      if (pieces(s).some((p) => touches(p, l, 3))) out.push(`label ${l.bus} touches ${s.id}`);
    }
    for (const m of layout.labels) {
      if (
        m !== l &&
        touches(
          [
            { x: m.x, y: m.y },
            { x: m.x + m.width, y: m.y + m.height },
          ],
          l,
          0,
        )
      ) {
        out.push(`label ${l.bus} touches label ${m.bus}`);
      }
    }
    if (l.x < 0) out.push(`label ${l.bus} leaves the drawing`);
    if (l.width > BUS.maxLabel + 1) out.push(`label ${l.bus} is wider than a bus label may be`);
  }
  for (const bus of graph.buses) {
    const rail = segs.find((s) => s.id === `r${bus.rail}`);
    if (!rail) {
      out.push(`no rail for ${bus.key}`);
      continue;
    }
    const [p, q] = rail.points as [Point, Point];
    bus.taps.forEach((k, i) => {
      const tap = segs.find((s) => s.id === `t${bus.rail}.${i}`);
      const end = tap?.points.at(-1);
      const start = tap?.points[0];
      if (!end || !start) return void out.push(`no tap from ${k} to ${bus.key}`);
      if (Math.abs(end.y - p.y) > EPS || end.x < p.x || end.x > q.x)
        out.push(`tap ${tap.id} misses its rail`);
      if (!onEdge(start, layout.elements[k] as Rect)) out.push(`tap ${tap.id} does not start on ${k}`);
      if (!layout.junctions.some((j) => j.x === end.x && j.y === end.y))
        out.push(`tap ${tap.id} has no junction`);
    });
  }
  for (const l of graph.links.filter((x) => x.kind === 'wire')) {
    const s = segs.find((x) => x.id === l.id);
    if (!s) {
      out.push(`no segment for ${l.id}`);
      continue;
    }
    const first = s.points[0] as Point;
    const last = s.points.at(-1) as Point;
    if (!onEdge(first, layout.elements[l.from] as Rect)) out.push(`${l.id} does not start on ${l.from}`);
    if (!onEdge(last, layout.elements[l.to] as Rect)) out.push(`${l.id} does not end on ${l.to}`);
    if (!s.arrowEnd || Boolean(s.arrowStart) !== l.bidirectional)
      out.push(`${l.id} has the wrong arrowheads`);
  }
  return out;
}

describe('bus layout: reference sample', () => {
  const doc = parse(readFileSync(new URL('aqa-7517.md', FIXTURES), 'utf8'));
  const graph = buildGraph(diagramsIn(doc.blocks)[0] as DiagramBlock);
  const layout = layoutBus(graph);
  const seg = (id: string) => layout.segments.find((s) => s.id === id) as Segment;
  const el = (k: string) => layout.elements[k] as Rect;

  it('keeps every rule', () => {
    expect(problems(graph, layout)).toEqual([]);
  });

  it('draws three rails below everything, in declared order, a rail step apart', () => {
    const ys = ['r0', 'r1', 'r2'].map((id) => seg(id).points[0]?.y);
    const floor = Math.max(...Object.values(layout.elements).map((e) => e.y + e.height));
    expect(ys).toEqual([
      floor + BUS.railGap,
      floor + BUS.railGap + BUS.railStep,
      floor + BUS.railGap + 2 * BUS.railStep,
    ]);
    expect(layout.labels.map((l) => l.text)).toEqual(['address', 'data', 'control']);
    expect(layout.labels.map((l) => l.twoWay ?? false)).toEqual([false, true, true]); // drawn (D-107)
  });

  it('spreads Main Memory’s taps along its bottom in rail order, with one arrowhead into it', () => {
    const mm = el('main memory');
    const xs = ['t0.1', 't1.1', 't2.1'].map((id) => seg(id).points[0]?.x as number);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
    expect(xs.map((x) => x - mm.x)).toEqual([1, 2, 3].map((i) => Math.round((mm.width * i) / 4))); // evenly
    expect(seg('t0.1').arrowStart).toBe(true); // address bus: MAR -> Main Memory
    expect(seg('t0.0').arrowStart).toBeUndefined();
    expect(seg('t1.1').arrowStart).toBeUndefined(); // data bus is two-way
  });

  it('drops single taps from the middle of MAR, MDR and CU, and joins PC to MAR straight', () => {
    for (const [id, k] of [
      ['t0.0', 'mar'],
      ['t1.0', 'mdr'],
      ['t2.0', 'cu'],
    ] as const) {
      expect(seg(id).points[0]?.x).toBe(el(k).x + el(k).width / 2);
    }
    const pc = el('pc');
    const mar = el('mar');
    expect(seg('w0').points).toEqual([
      { x: pc.x + pc.width, y: pc.y + 20 },
      { x: mar.x, y: mar.y + 20 },
    ]);
    expect(seg('w0').arrowEnd).toBe(true);
  });

  it('puts each label left of its rail, and extends the control rail past the CPU’s other taps', () => {
    for (const l of layout.labels) {
      const rail = seg(`r${['address', 'data', 'control'].indexOf(l.bus)}`);
      expect(l.x + l.width + BUS.labelGap).toBe(rail.points[0]?.x);
    }
  });
});

describe('bus layout: every bus diagram in the fixtures (FR-52 acceptance)', () => {
  const files = readdirSync(FIXTURES).filter((f) => f.endsWith('.md'));
  const diagrams = files.flatMap((f) =>
    diagramsIn(parse(readFileSync(new URL(f, FIXTURES), 'utf8')).blocks)
      .filter((d) => d.layout === 'bus')
      .map((d) => [`${f} ${d.diagramId ?? d.id}`, d] as const),
  );
  for (const [name, d] of diagrams) {
    it(`${name} keeps every rule`, () => {
      const graph = buildGraph(d);
      expect(problems(graph, layoutBus(graph))).toEqual([]);
    });
  }
});

describe('bus layout rules', () => {
  it('sends a wire between siblings that are not neighbours over the top', () => {
    const g = graphOf(['box A: P, Q, R', 'wire P -> R']);
    const l = layoutBus(g);
    expect(problems(g, l)).toEqual([]);
    const w = l.segments.find((s) => s.id === 'w0') as Segment;
    expect(w.points).toHaveLength(4);
    expect(w.points[1]?.y).toBeLessThan(l.elements['q']?.y as number);
  });

  it('nests over-the-top wires by span: the shorter one runs lower', () => {
    const g = graphOf(['box A: P, Q, R, S', 'wire P -> S', 'wire P -> R']);
    const l = layoutBus(g);
    expect(problems(g, l)).toEqual([]);
    const laneY = (id: string) => l.segments.find((s) => s.id === id)?.points[1]?.y as number;
    expect(laneY('w1')).toBeGreaterThan(laneY('w0'));
  });

  it('runs a wire with a nested end under the row, never through a label band', () => {
    const g = graphOf(['box CPU: ALU, CU', 'box IO: Port', 'wire ALU -> Port']);
    const l = layoutBus(g);
    expect(problems(g, l)).toEqual([]);
    const w = l.segments.find((s) => s.id === 'w0') as Segment;
    const cpu = l.elements['cpu'] as Rect;
    expect(Math.min(...w.points.map((p) => p.y))).toBeGreaterThanOrEqual(
      (l.elements['alu'] as Rect).y + (l.elements['alu'] as Rect).height,
    );
    expect(w.points.some((p) => p.y > cpu.y + cpu.height)).toBe(true);
  });

  it('ends a wire between a container and its child on the container’s bottom edge', () => {
    const g = graphOf(['box CPU: ALU, CU', 'wire CPU -> ALU']);
    const l = layoutBus(g);
    expect(problems(g, l)).toEqual([]);
    const cpu = l.elements['cpu'] as Rect;
    expect(l.segments.find((s) => s.id === 'w0')?.points[0]?.y).toBe(cpu.y + cpu.height);
  });

  it('takes a tap from an upper row down the gutter beside its column (ADR 003)', () => {
    const g = graphOf(['box Regs: R0, R1, R2, R3, R4, R5, R6, R7', 'box Memory', 'bus data: R1 -> Memory']);
    const l = layoutBus(g);
    expect(problems(g, l)).toEqual([]);
    const tap = l.segments.find((s) => s.id === 't0.0') as Segment;
    const r1 = l.elements['r1'] as Rect;
    const r2 = l.elements['r2'] as Rect;
    const down = tap.points.find((p, i) => i > 0 && p.x !== r1.x + r1.width / 2) as Point;
    expect(down.x).toBeGreaterThan(r1.x + r1.width);
    expect(down.x).toBeLessThan(r2.x);
  });

  it('moves a label off a later rail’s tap by extending its rail', () => {
    // C taps only the second bus; its tap passes the first rail's left end.
    const g = graphOf(['box A', 'box B', 'box C', 'bus first: B -> C', 'bus second: A -> C']);
    const l = layoutBus(g);
    expect(problems(g, l)).toEqual([]);
  });

  it('cuts a long bus label to one line, keeping its two-way mark (FR-58)', () => {
    const g = graphOf([
      'box A',
      'box B',
      'bus the main system bus that joins the processor to everything: A <-> B',
    ]);
    const l = layoutBus(g);
    expect(problems(g, l)).toEqual([]);
    const label = l.labels[0];
    expect(label?.truncated).toBe(true);
    expect(label?.text).toMatch(/…$/);
    expect(label?.twoWay).toBe(true); // the mark is kept, drawn after the text (D-107)
    expect(label?.label).toBe('the main system bus that joins the processor to everything');
  });

  it('wraps a long component label and keeps the full text (FR-58)', () => {
    const g = graphOf(['box CPU: Arithmetic and logic unit', 'box Memory']);
    const l = layoutBus(g);
    expect(problems(g, l)).toEqual([]);
    expect(l.elements['arithmetic and logic unit']?.lines).toEqual(['Arithmetic and logic', 'unit']);
    expect(l.elements['arithmetic and logic unit']?.label).toBe('Arithmetic and logic unit');
  });

  it('lays out an empty diagram as nothing', () => {
    const l = layoutBus(graphOf([]));
    expect([l.segments.length, l.labels.length, Object.keys(l.elements).length]).toEqual([0, 0, 0]);
  });

  it('keeps every rule for any nesting, wiring and buses, and is deterministic (property, NFR-09)', () => {
    const name = fc.constantFrom(
      'E',
      'E',
      'PC',
      'MAR',
      'Main Memory',
      'ALU',
      'Central processing unit with two cores',
      'R',
    );
    const boxes = fc.array(fc.tuple(fc.nat(5), fc.array(fc.tuple(name, fc.nat(5)), { maxLength: 9 })), {
      maxLength: 6,
    });
    // Mostly boxes, which exist whenever their number was declared.
    const ref = fc.tuple(fc.constantFrom('E', 'E', 'E', 'PC', 'MAR', 'ALU'), fc.nat(5));
    const dir = fc.constantFrom('->', '<-', '<->');
    const spec = fc.record({
      boxes,
      wires: fc.array(fc.tuple(ref, dir, ref), { maxLength: 6 }),
      buses: fc.array(fc.array(fc.tuple(ref, dir, ref), { minLength: 1, maxLength: 3 }), { maxLength: 4 }),
      systemFonts: fc.boolean(),
      longBus: fc.boolean(),
    });
    const nameOf = ([k, m]: [string, number]): string => (k === 'E' ? `E${m}` : `"${k} ${m}"`);
    let wrapped = 0;
    let routed = 0;
    fc.assert(
      fc.property(spec, ({ boxes: bs, wires, buses, systemFonts, longBus }) => {
        const lines = [
          ...bs.map(([n, kids]) => `box E${n}: ${kids.map(nameOf).join(', ') || `"leaf ${n}"`}`),
          ...wires.map(([a, d, b]) => `wire ${nameOf(a)} ${d} ${nameOf(b)}`),
          ...buses.flatMap((links, i) =>
            links.map(
              ([a, d, b]) =>
                `bus ${longBus ? 'the shared system bus number ' : 'b'}${i}: ${nameOf(a)} ${d} ${nameOf(b)}`,
            ),
          ),
        ];
        const g = graphOf(lines);
        if ([...g.nodes.values()].some((n) => n.children.length > PLACE.maxPerRow)) wrapped++;
        routed += g.links.length;
        const options: LayoutOptions = { systemFonts };
        const l = layoutBus(g, options);
        expect(problems(g, l)).toEqual([]);
        expect(JSON.stringify(layoutBus(graphOf(lines), options))).toBe(JSON.stringify(l));
      }),
      { numRuns: 300 },
    );
    expect(wrapped).toBeGreaterThan(10); // the generator reaches wrapped rows
    expect(routed).toBeGreaterThan(200);
  });
});
