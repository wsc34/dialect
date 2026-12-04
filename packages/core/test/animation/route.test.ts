/**
 * Routing (WBS 6.1.2; FR-62; grammar-animation §2.3; AS-4; D-025, D-095).
 */
import { readFileSync } from 'node:fs';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type {
  AnimationBlock,
  Block,
  DiagramBlock,
  DiagramLayout,
  Point,
  Signal,
  Transfer,
} from '../../src/ast.js';
import { Router, TIE } from '../../src/animation/route.js';
import { buildGraph } from '../../src/diagram/graph.js';
import { layoutOf } from '../../src/diagram/layout.js';
import { parse } from '../../src/parse/document.js';

const fixture = (name: string): string =>
  readFileSync(new URL(`../../../../demo/fixtures/${name}`, import.meta.url), 'utf8');

function blocksOf<T extends Block['type']>(blocks: readonly Block[], type: T): Extract<Block, { type: T }>[] {
  return blocks.flatMap((b) =>
    b.type === type
      ? [b as Extract<Block, { type: T }>]
      : b.type === 'page'
        ? blocksOf(b.children, type)
        : [],
  );
}

/** A router for the first diagram in `source`, and the transfers of its animations, in order. */
function setUp(source: string): {
  router: Router;
  layout: DiagramLayout | undefined;
  items: (Transfer | Signal)[];
} {
  const doc = parse(source);
  const d = blocksOf(doc.blocks, 'diagram')[0] as DiagramBlock;
  const graph = buildGraph(d);
  const layout = layoutOf(graph);
  const items = blocksOf(doc.blocks, 'animation').flatMap((a: AnimationBlock) =>
    a.steps.flatMap((s) =>
      s.items.filter((i): i is Transfer | Signal => i.kind === 'transfer' || i.kind === 'signal'),
    ),
  );
  return { router: new Router(graph, layout), layout, items };
}
const doc = (diagram: string[], steps: string[], info = 'id=d'): string =>
  [
    '```diagram ' + info,
    ...diagram,
    '```',
    '```animation for=d',
    ...steps.map((s, i) => `${i + 1}: ${s}`),
    '```',
    '',
  ].join('\n');
const codes = (r: { diagnostics: readonly { code: string }[] }) => r.diagnostics.map((d) => d.code);
const near = (
  p: Point | undefined,
  box: { x: number; y: number; width: number; height: number } | undefined,
) =>
  p !== undefined &&
  box !== undefined &&
  p.x >= box.x - 0.5 &&
  p.x <= box.x + box.width + 0.5 &&
  p.y >= box.y - 0.5 &&
  p.y <= box.y + box.height + 0.5;

describe('routing: the reference sample (FR-62)', () => {
  const { router, layout, items } = setUp(fixture('aqa-7517.md'));
  const routes = items.map((i) => router.route(i));

  it('routes every transfer, with no diagnostics', () => {
    expect(routes.flatMap((r) => r.diagnostics)).toEqual([]);
    expect(routes.map((r) => r.route?.through)).toEqual([
      ['pc', 'mar'],
      ['mar', 'main memory'],
      ['cu', 'main memory'],
      ['main memory', 'mdr'],
      ['mdr', 'cir'],
    ]);
  });

  it('goes by wire or by bus: taps and the rail between them (AS-4)', () => {
    expect(routes.map((r) => r.route?.hops.map((h) => h.link))).toEqual([
      ['w0'],
      ['b0.0'],
      ['b2.0'],
      ['b1.0'],
      ['w1'],
    ]);
    const viaBus = routes[1]?.route;
    const ys = viaBus?.points.map((p) => p.y) ?? [];
    expect(Math.max(...ys)).toBeGreaterThan((layout?.elements['main memory']?.y ?? 0) + 100); // down to the rail
  });

  it('starts at the source and ends at the destination, along the drawing', () => {
    for (const [i, r] of routes.entries()) {
      const item = items[i] as Transfer;
      const pts = r.route?.points ?? [];
      expect(near(pts[0], layout?.elements[item.from.key]), item.from.text).toBe(true);
      expect(near(pts.at(-1), layout?.elements[item.to.key]), item.to.text).toBe(true);
      for (let k = 1; k < pts.length; k++) {
        const [a, b] = [pts[k - 1] as Point, pts[k] as Point];
        expect(a.x === b.x || a.y === b.y, `${item.from.text}: orthogonal`).toBe(true);
      }
      const drawn = pts
        .slice(1)
        .reduce((n, p, k) => n + Math.hypot(p.x - (pts[k] as Point).x, p.y - (pts[k] as Point).y), 0);
      expect(r.route?.length).toBeCloseTo(drawn, 6);
    }
  });
});

describe('routing: the network sample (FR-62 acceptance)', () => {
  const extra = [
    '',
    '```animation for=network',
    '1: Client -> Server',
    '2: Client -> Server via Router C',
    '3: Server -> Client via Router B',
    '```',
    '',
  ].join('\n');
  const { router, items } = setUp(fixture('network.md') + extra);

  it('needs `via`: two equally short routes are an error that lists them and uses the first', () => {
    const r = router.route(items[0] as Transfer);
    expect(codes(r)).toEqual(['DL0602']);
    expect(r.diagnostics[0]?.message).toBe(
      '2 equally short routes from `Client` to `Server`: Client → Router A → Router B → Server; Client → Router A → Router C → Server; add `via`',
    );
    expect(r.diagnostics[0]?.suggestion).toBe('add `via Router B` to choose; the first route is used');
    expect(r.route?.through).toEqual(['client', 'router a', 'router b', 'server']);
  });

  it('routes correctly with `via`', () => {
    expect(router.route(items[1] as Transfer)).toMatchObject({
      diagnostics: [],
      route: { through: ['client', 'router a', 'router c', 'server'] },
    });
    expect(router.route(items[2] as Transfer)).toMatchObject({
      diagnostics: [],
      route: { through: ['server', 'router b', 'router a', 'client'] },
    });
  });
});

describe('routing: rules (grammar §2.3)', () => {
  const chain = ['box A', 'box B', 'box C', 'box D', 'wire A -> B', 'wire B -> C', 'wire C <-> D'];

  it('follows one-way links forwards, and reports going against one (DL0603)', () => {
    const { router, items } = setUp(doc(chain, ['A -> D', 'D -> A', 'D -> B']));
    expect(router.route(items[0] as Transfer).route?.through).toEqual(['a', 'b', 'c', 'd']);
    const back = router.route(items[1] as Transfer);
    expect(back.route).toBeUndefined();
    expect(codes(back)).toEqual(['DL0603']);
    expect(back.diagnostics[0]?.message).toBe('`wire` only goes `B → C`');
    expect(codes(router.route(items[2] as Transfer))).toEqual(['DL0603']);
  });

  it('names the bus that only goes one way', () => {
    const extra = ['', '```animation for=cpu', '1: Main Memory -> MAR', '```', ''].join('\n');
    const { router, items } = setUp(fixture('aqa-7517.md') + extra);
    const r = router.route(items.at(-1) as Transfer);
    expect(r.diagnostics[0]?.message).toBe('`address bus` only goes `MAR → Main Memory`');
  });

  it('reports no route at all (DL0601)', () => {
    const { router, items } = setUp(doc(['box A', 'box B', 'box C', 'wire A -> B'], ['A -> C']));
    const r = router.route(items[0] as Transfer);
    expect(codes(r)).toEqual(['DL0601']);
    expect(r.diagnostics[0]?.message).toBe('no route from `A` to `C`');
    expect(r.route).toBeUndefined();
  });

  it('passes through each `via` in order, and ignores one that no route passes (DL0604)', () => {
    const diamond = [
      'box A',
      'box B',
      'box C',
      'box D',
      'box E',
      'wire A <-> B',
      'wire A <-> C',
      'wire B <-> D',
      'wire C <-> D',
      'wire D -> E',
    ];
    const { router, items } = setUp(
      doc(diamond, ['A -> D via C', 'A -> A via B', 'A -> D via E', 'B -> C via A, D']),
    );
    expect(router.route(items[0] as Transfer).route?.through).toEqual(['a', 'c', 'd']);
    const loop = router.route(items[1] as Transfer);
    expect(loop.route?.through).toEqual(['a']); // the same element: no travel
    const ignored = router.route(items[2] as Transfer);
    expect(codes(ignored)[0]).toBe('DL0604');
    expect(ignored.route?.through.at(-1)).toBe('d'); // the shortest route, without the via
    expect(ignored.diagnostics[0]?.message).toBe('`E` is not on any route from `A` to `D`; `via` ignored');
    const two = router.route(items[3] as Transfer).route?.through ?? [];
    expect([two[0], two[1], two.at(-2), two.at(-1)]).toEqual(['b', 'a', 'd', 'c']); // B, via A, then D, to C
  });

  it('prefers the shorter drawn route over the one with fewer hops (AS-4)', () => {
    // The direct wire A -> C goes over the top of B; through B are two short straight wires.
    const { router, layout, items } = setUp(
      doc(['box A', 'box B', 'box C', 'wire A -> B', 'wire B -> C', 'wire A -> C'], ['A -> C']),
    );
    const r = router.route(items[0] as Transfer);
    const lengths = layout?.segments.map((s) => [s.id, s.length]);
    expect(lengths).toBeDefined();
    expect(r.diagnostics).toEqual([]);
    const via =
      Number(lengths?.find(([id]) => id === 'w0')?.[1]) + Number(lengths?.find(([id]) => id === 'w1')?.[1]);
    const direct = Number(lengths?.find(([id]) => id === 'w2')?.[1]);
    expect(r.route?.through).toEqual(via < direct ? ['a', 'b', 'c'] : ['a', 'c']);
    expect(Math.abs(via - direct)).toBeGreaterThanOrEqual(TIE);
  });

  it('counts hops on a diagram that is not drawn', () => {
    const flat = ['box CPU: A', 'box B', 'box C', 'wire A <-> B', 'wire B <-> C', 'wire A <-> C'];
    const { router, layout, items } = setUp(doc(flat, ['A -> C'], 'id=d layout=flow'));
    expect(layout).toBeUndefined();
    const r = router.route(items[0] as Transfer);
    expect(r.route).toMatchObject({ through: ['a', 'c'], length: 1, points: [] });
    expect(r.diagnostics).toEqual([]);
  });

  it('routes signals the same way', () => {
    const { router, items } = setUp(doc(chain, ['"go": A ~> C']));
    expect(router.route(items[0] as Signal).route?.through).toEqual(['a', 'b', 'c']);
  });
});

describe('routing: robustness', () => {
  it('stays fast on a dense two-way mesh', () => {
    const names = Array.from({ length: 14 }, (_, i) => `N${i}`);
    const wires = names.flatMap((a, i) => names.slice(i + 1).map((b) => `wire ${a} <-> ${b}`));
    const { router, items } = setUp(
      doc([...names.map((n) => `box ${n}`), ...wires], ['N0 -> N13', 'N3 -> N7 via N9, N1']),
    );
    const t = performance.now();
    for (const i of items) router.route(i);
    expect(performance.now() - t).toBeLessThan(1000);
  });

  it('every route respects directions, is simple per leg, and is deterministic (property)', () => {
    const n = 6;
    const spec = fc.record({
      wires: fc.array(fc.tuple(fc.nat(n - 1), fc.constantFrom('->', '<->'), fc.nat(n - 1)), {
        minLength: 1,
        maxLength: 10,
      }),
      pairs: fc.array(fc.tuple(fc.nat(n - 1), fc.nat(n - 1)), { minLength: 1, maxLength: 4 }),
      flow: fc.boolean(),
    });
    fc.assert(
      fc.property(spec, ({ wires, pairs, flow }) => {
        const boxes = Array.from({ length: n }, (_, i) => `box E${i}`);
        const ws = wires.filter(([a, , b]) => a !== b).map(([a, d, b]) => `wire E${a} ${d} E${b}`);
        const source = doc(
          [...boxes, ...ws],
          pairs.map(([a, b]) => `E${a} -> E${b}`),
          flow ? 'id=d layout=flow' : 'id=d',
        );
        const { router, items } = setUp(source);
        const graph = buildGraph(blocksOf(parse(source).blocks, 'diagram')[0] as DiagramBlock);
        for (const item of items) {
          const r = router.route(item);
          expect(JSON.stringify(setUp(source).router.route(item))).toBe(JSON.stringify(r));
          if (!r.route) {
            expect(codes(r).some((c) => c === 'DL0601' || c === 'DL0603')).toBe(true);
            continue;
          }
          expect(r.route.through[0]).toBe(item.from.key);
          expect(r.route.through.at(-1)).toBe(item.to.key);
          expect(new Set(r.route.through).size).toBe(r.route.through.length);
          r.route.hops.forEach((h, k) => {
            expect(graph.arcs.get(h.from)?.some((a) => a.link === h.link && a.to === h.to)).toBe(true);
            expect([h.from, h.to]).toEqual([r.route?.through[k], r.route?.through[k + 1]]);
          });
        }
      }),
      { numRuns: 200 },
    );
  });
});
