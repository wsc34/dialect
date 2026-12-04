/**
 * Bus template placement (WBS 5.2.1, FR-52, ADR 003): deterministic, and no overlapping
 * elements in any fixture. Children sit inside their container's padding, siblings never
 * overlap, every label fits its box, and the same input always gives the same placement.
 */
import { readdirSync, readFileSync } from 'node:fs';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Block, DiagramBlock } from '../../src/ast.js';
import { ancestors, buildGraph, type DiagramGraph } from '../../src/diagram/graph.js';
import { textWidth } from '../../src/diagram/measure.js';
import {
  PLACE,
  placeBus,
  type PlaceOptions,
  type PlacedBox,
  type Placement,
} from '../../src/diagram/place.js';
import { parseDiagram } from '../../src/parse/diagram.js';
import { parse } from '../../src/parse/document.js';
import { scan, type FenceNode } from '../../src/scan.js';

const FIXTURES = new URL('../../../../demo/fixtures/', import.meta.url);

function diagramsIn(blocks: readonly Block[]): DiagramBlock[] {
  return blocks.flatMap((b) =>
    b.type === 'diagram' ? [b] : b.type === 'page' ? diagramsIn(b.children) : [],
  );
}

const graphOf = (body: string[]): DiagramGraph => {
  const fence = scan(['```diagram', ...body, '```', ''].join('\n')).children[0] as FenceNode;
  return buildGraph(parseDiagram(fence, 0).block);
};

const inside = (a: PlacedBox, b: PlacedBox): boolean =>
  a.x >= b.x && a.y >= b.y && a.x + a.width <= b.x + b.width && a.y + a.height <= b.y + b.height;
const overlaps = (a: PlacedBox, b: PlacedBox): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** Every placement rule; returns the broken ones, so a failure says what went wrong. */
function problems(graph: DiagramGraph, p: Placement): string[] {
  const out: string[] = [];
  const boxes = [...p.boxes.values()];
  if (boxes.length !== graph.nodes.size) out.push(`placed ${boxes.length} of ${graph.nodes.size}`);
  for (const b of boxes) {
    if (b.x < 0 || b.y < 0 || b.x + b.width > p.width + 1e-9 || b.y + b.height > p.height + 1e-9) {
      out.push(`${b.key} outside the diagram`);
    }
    const weight = b.isContainer ? 600 : 400;
    // Every drawn line fits across the box, and the lines fit down it (5.2.3, FR-58).
    for (const line of b.lines) {
      if (textWidth(line, PLACE.labelSize, weight) + 2 * PLACE.labelPad > b.width + 1) {
        out.push(`${b.key}: label does not fit`);
      }
    }
    const tall = b.isContainer ? PLACE.padTop : b.lines.length * PLACE.lineHeight + 2 * PLACE.labelPad;
    if (b.isContainer ? b.lines.length !== 1 : tall > b.height) out.push(`${b.key}: label lines do not fit`);
    if (b.truncated !== (b.lines.join(' ') !== b.label.split(/\s+/).filter(Boolean).join(' '))) {
      out.push(`${b.key}: truncated is wrong`);
    }
    const parent = graph.nodes.get(b.key)?.parent;
    const pb = parent === undefined ? undefined : p.boxes.get(parent);
    if (pb) {
      const content = {
        ...pb,
        x: pb.x + PLACE.pad,
        y: pb.y + PLACE.padTop,
        width: pb.width - 2 * PLACE.pad,
        height: pb.height - PLACE.padTop - PLACE.pad,
      };
      if (!inside(b, content)) out.push(`${b.key} not inside ${parent}'s padding`);
    }
  }
  for (const a of boxes) {
    for (const b of boxes) {
      if (a.key >= b.key) continue;
      const nested = ancestors(graph, a.key).includes(b.key) || ancestors(graph, b.key).includes(a.key);
      if (!nested && overlaps(a, b)) out.push(`${a.key} overlaps ${b.key}`);
    }
  }
  return out;
}

describe('placement: reference sample', () => {
  const doc = parse(readFileSync(new URL('aqa-7517.md', FIXTURES), 'utf8'));
  const graph = buildGraph(diagramsIn(doc.blocks)[0] as DiagramBlock);
  const p = placeBus(graph);
  const at = (k: string) => {
    const b = p.boxes.get(k) as PlacedBox;
    return [b.x, b.y, b.width, b.height];
  };

  it('puts CPU and Main Memory side by side, bottom-aligned, with the registers in one row', () => {
    expect(problems(graph, p)).toEqual([]);
    expect([...p.boxes.keys()]).toEqual(['cpu', 'cu', 'pc', 'mar', 'mdr', 'cir', 'main memory']);
    expect(at('cpu')).toEqual([0, 0, 392, 92]);
    expect(at('cu')).toEqual([16, 36, 56, 40]);
    // PC -> MAR and MDR -> CIR are wired: their gaps are 24, the others 16.
    expect(at('pc')[0]).toBe(88);
    expect(at('mar')[0]).toBe(168);
    expect(at('mdr')[0]).toBe(240);
    expect(at('cir')[0]).toBe(320);
    const mm = at('main memory');
    expect(mm[0]).toBe(392 + PLACE.topGap);
    expect((mm[1] as number) + (mm[3] as number)).toBe(92); // bottom-aligned with the CPU
    expect(mm[3]).toBe(PLACE.topHeight);
    expect(p.width).toBe(392 + PLACE.topGap + (mm[2] as number));
    expect(p.height).toBe(92);
  });
});

describe('placement: every bus diagram in the fixtures (FR-52 acceptance)', () => {
  const files = readdirSync(FIXTURES).filter((f) => f.endsWith('.md'));
  const diagrams = files.flatMap((f) =>
    diagramsIn(parse(readFileSync(new URL(f, FIXTURES), 'utf8')).blocks)
      .filter((d) => d.layout === 'bus')
      .map((d) => [`${f} ${d.diagramId ?? d.id}`, d] as const),
  );

  it('finds bus diagrams to check', () => {
    expect(diagrams.length).toBeGreaterThanOrEqual(3);
  });

  for (const [name, d] of diagrams) {
    it(`${name}: no overlaps, children inside their padding, labels fit`, () => {
      const graph = buildGraph(d);
      expect(problems(graph, placeBus(graph))).toEqual([]);
    });
  }
});

describe('placement rules', () => {
  it('wraps more than six children into rows with aligned columns (ADR 003)', () => {
    const g = graphOf(['box Registers: R0, R1, R2, R3, R4, R5, R6, Program Counter']);
    const p = placeBus(g);
    expect(problems(g, p)).toEqual([]);
    const x = (k: string) => p.boxes.get(k)?.x;
    const y = (k: string) => p.boxes.get(k)?.y;
    expect(y('r6')).toBeGreaterThan(y('r0') as number);
    expect(x('r6')).toBe(x('r0'));
    expect(x('program counter')).toBe(x('r1'));
    expect(y('r5')).toBe(y('r0'));
  });

  it('gives wired neighbours a wider gap; a wire against the flow counts too', () => {
    const g = graphOf(['box A: P, Q, R', 'wire R <- Q']);
    const p = placeBus(g);
    const right = (k: string) => (p.boxes.get(k)?.x ?? 0) + (p.boxes.get(k)?.width ?? 0);
    expect((p.boxes.get('q')?.x ?? 0) - right('p')).toBe(PLACE.gap);
    expect((p.boxes.get('r')?.x ?? 0) - right('q')).toBe(PLACE.wireGap);
  });

  it('makes a container as wide as its label, up to a limit; then the label is cut (FR-58)', () => {
    const g = graphOf([
      'box Central processing unit: X',
      'box A very long container label that is far wider than anything inside it: Y',
    ]);
    const p = placeBus(g);
    expect(problems(g, p)).toEqual([]);
    expect(p.boxes.get('central processing unit')?.lines).toEqual(['Central processing unit']);
    const long = p.boxes.get('a very long container label that is far wider than anything inside it');
    expect(long?.truncated).toBe(true);
    expect(long?.lines[0]).toMatch(/…$/);
    expect(long?.width).toBeLessThanOrEqual(PLACE.containerLabel + 2 * PLACE.labelPad);
  });

  it('makes room for wider system fonts (--system-fonts, D-077)', () => {
    const g = graphOf(['box Processor: Level 1 instruction cache, Main Memory Controller']);
    const system: PlaceOptions = { systemFonts: true };
    const own = placeBus(g);
    const sys = placeBus(g, {}, system);
    expect(problems(g, own)).toEqual([]);
    expect((sys.boxes.get('processor')?.width ?? 0) > (own.boxes.get('processor')?.width ?? 0)).toBe(true);
  });

  it('places nothing for an empty diagram', () => {
    const p = placeBus(graphOf([]));
    expect([p.width, p.height, p.boxes.size]).toEqual([0, 0, 0]);
  });

  it('holds for any nesting of boxes, and is deterministic (property, NFR-09)', () => {
    // 'E' names another box, so boxes nest (and sometimes cycle, which the parser breaks).
    const name = fc.constantFrom(
      'E',
      'E',
      'PC',
      'MAR',
      'Main Memory',
      'ALU',
      'Control Unit',
      'Level 1 cache',
    );
    const spec = fc.array(fc.tuple(fc.nat(12), fc.array(fc.tuple(name, fc.nat(12)), { maxLength: 9 })), {
      maxLength: 10,
    });
    let maxDepth = 0;
    fc.assert(
      fc.property(spec, (boxes) => {
        const child = ([k, m]: [string, number]): string => (k === 'E' ? `E${m}` : `"${k} ${m}"`);
        const lines = boxes.map(([n, kids]) => `box E${n}: ${kids.map(child).join(', ') || `"leaf ${n}"`}`);
        const g = graphOf(lines);
        maxDepth = Math.max(maxDepth, ...[...g.nodes.values()].map((node) => node.depth));
        const p = placeBus(g);
        expect(problems(g, p)).toEqual([]);
        expect(JSON.stringify([...placeBus(graphOf(lines)).boxes])).toBe(JSON.stringify([...p.boxes]));
      }),
      { numRuns: 300 },
    );
    expect(maxDepth).toBeGreaterThanOrEqual(3); // the generator really nests
  });
});
