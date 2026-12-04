/**
 * Flow template (WBS 5.4.1, FR-53, ADR 003, D-091): a left-to-right pipeline.
 *
 * - **Layers.** Each element goes in the layer after the furthest element that leads to it
 *   (longest path). A connection that would close a cycle is laid out backwards (found by a
 *   depth-first search in declaration order) but still drawn in its own direction.
 * - **Order.** Layer 0 keeps declaration order; each later layer is ordered once by the mean
 *   position of what leads to each element (barycentre), ties by declaration order.
 * - **Long connections.** A connection across several layers passes each layer in its own slot,
 *   ordered with that layer's elements, so it runs between boxes, never through them.
 * - **Geometry.** Layers are columns, each centred vertically; elements in a layer stack with a
 *   gap. A connection leaves its element's right edge and enters the next one's left edge, at
 *   points spread along the edge in the order of the other ends, and turns once in the gap
 *   between columns, in a lane of its own.
 *
 * Flow draws flat diagrams: a bus link is drawn as a wire (DL0413), and a diagram with
 * containers is not drawn (DL0415, `flowDrawable`). Everything is in a fixed order and on whole
 * pixels, so the same input always gives the same picture (NFR-09).
 */
import type { DiagramLayout, ElementBox, Point, Segment } from '../ast.js';
import type { DiagramGraph, GraphLink } from './graph.js';
import { fitLabel } from './labels.js';
import { PLACE } from './place.js';
import { segment } from './segment.js';

export const FLOW = {
  /** Smallest gap between columns; more lanes widen it. */
  layerGap: 48,
  /** Between elements stacked in a column. */
  stackGap: 24,
  /** The height a long connection's slot takes in a layer it passes. */
  slot: 8,
  /** Room around a turning lane at each side of a gap. */
  lanePad: 16,
  /** Around the whole drawing, for value badges and halos (as in the bus template). */
  margin: 16,
  /** Spacing of connection points on an element's edge: room for an arrowhead each. */
  port: 16,
} as const;

const L = PLACE.lane;

export interface FlowOptions {
  /** `--system-fonts`: labels measured with a safety margin (FR-58). */
  readonly systemFonts?: boolean;
}

/** Whether the flow template can draw this diagram: it has elements and no containers (D-091). */
export function flowDrawable(graph: DiagramGraph): boolean {
  return graph.roots.length > 0 && [...graph.nodes.values()].every((n) => !n.isContainer);
}

/** One edge of the layered graph, left to right, through its slots in the layers it passes. */
interface Edge {
  readonly link: GraphLink;
  /** Left and right ends, after a cycle-closing connection is turned round. */
  readonly left: string;
  readonly right: string;
  /** The link runs right to left: its points are reversed when drawn. */
  readonly reversed: boolean;
  /** Slot ids in the layers between its ends (`~<link>.<layer>`). */
  readonly slots: string[];
}

interface Item {
  readonly id: string;
  /** Declaration index of the element, or of the edge's left end for a slot. */
  readonly order: number;
  readonly sub: number;
  readonly slot: boolean;
  width: number;
  height: number;
  x: number;
  y: number;
}

export function layoutFlow(graph: DiagramGraph, options: FlowOptions = {}): DiagramLayout {
  const systemFonts = options.systemFonts ?? false;
  const keys = graph.roots;
  const order = new Map(keys.map((k, i) => [k, i]));

  // Cycles: a depth-first search in declaration order turns round each edge to an element still
  // on the stack.
  const out = new Map<string, GraphLink[]>(keys.map((k) => [k, []]));
  for (const link of graph.links) out.get(link.from)?.push(link);
  const state = new Map<string, 'open' | 'done'>();
  const backwards = new Set<string>();
  const visit = (k: string): void => {
    state.set(k, 'open');
    for (const link of out.get(k) ?? []) {
      const s = state.get(link.to);
      if (s === 'open') backwards.add(link.id);
      else if (s === undefined) visit(link.to);
    }
    state.set(k, 'done');
  };
  for (const k of keys) if (!state.has(k)) visit(k);

  const edges: Edge[] = graph.links.map((link) => {
    const reversed = backwards.has(link.id);
    return {
      link,
      left: reversed ? link.to : link.from,
      right: reversed ? link.from : link.to,
      reversed,
      slots: [],
    };
  });

  // Layers by longest path, in topological order (declaration order among the ready).
  const layer = new Map<string, number>(keys.map((k) => [k, 0]));
  const incoming = new Map<string, number>(keys.map((k) => [k, 0]));
  for (const e of edges) incoming.set(e.right, (incoming.get(e.right) ?? 0) + 1);
  const ready = keys.filter((k) => incoming.get(k) === 0);
  while (ready.length) {
    const k = ready.shift() as string;
    for (const e of edges) {
      if (e.left !== k) continue;
      layer.set(e.right, Math.max(layer.get(e.right) ?? 0, (layer.get(k) ?? 0) + 1));
      const left = (incoming.get(e.right) ?? 0) - 1;
      incoming.set(e.right, left);
      if (left === 0) ready.push(e.right);
    }
    ready.sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
  }
  const layerOf = (k: string): number => layer.get(k) ?? 0;
  const count = Math.max(...keys.map(layerOf)) + 1;

  // Items per layer: elements, then a slot in each layer a long edge passes.
  const items = new Map<string, Item>();
  const layers: Item[][] = Array.from({ length: count }, () => []);
  for (const k of keys) {
    const item: Item = {
      id: k,
      order: order.get(k) ?? 0,
      sub: -1,
      slot: false,
      width: 0,
      height: 0,
      x: 0,
      y: 0,
    };
    items.set(k, item);
    layers[layerOf(k)]?.push(item);
  }
  edges.forEach((e, n) => {
    for (let l = layerOf(e.left) + 1; l < layerOf(e.right); l++) {
      const id = `~${e.link.id}.${l}`;
      const item: Item = {
        id,
        order: order.get(e.left) ?? 0,
        sub: n,
        slot: true,
        width: 0,
        height: FLOW.slot,
        x: 0,
        y: 0,
      };
      e.slots.push(id);
      items.set(id, item);
      layers[l]?.push(item);
    }
  });
  /** Each edge as its hops between neighbouring layers: [left item, right item]. */
  const hops = edges.map((e) => {
    const path = [e.left, ...e.slots, e.right];
    return path.slice(1).map((to, i) => [path[i] as string, to] as const);
  });

  // Order: layer 0 by declaration, then each layer once by barycentre.
  const tie = (a: Item, b: Item): number => a.order - b.order || a.sub - b.sub;
  const rank = new Map<string, number>();
  layers.forEach((items, l) => {
    if (l > 0) {
      const centre = new Map<string, number>();
      for (const item of items) {
        const from = hops
          .flat()
          .filter(([, to]) => to === item.id)
          .map(([f]) => rank.get(f) ?? 0);
        centre.set(item.id, from.length ? from.reduce((s, x) => s + x, 0) / from.length : Infinity);
      }
      items.sort((a, b) => (centre.get(a.id) ?? 0) - (centre.get(b.id) ?? 0) || tie(a, b));
    } else {
      items.sort(tie);
    }
    items.forEach((item, i) => rank.set(item.id, i));
  });

  // Sizes: each element like a component (wrapped label), tall enough for its connection points.
  const ends = new Map<string, { left: number; right: number }>(keys.map((k) => [k, { left: 0, right: 0 }]));
  for (const [from, to] of hops.flat()) {
    const a = ends.get(from);
    const b = ends.get(to);
    if (a) a.right++;
    if (b) b.left++;
  }
  const fits = new Map<string, ReturnType<typeof fitLabel>>();
  for (const k of keys) {
    const node = graph.nodes.get(k);
    const item = items.get(k) as Item;
    const fit = fitLabel(node?.label ?? k, PLACE.maxLabel, 2, {
      size: PLACE.labelSize,
      weight: 400,
      systemFonts,
    });
    fits.set(k, fit);
    const e = ends.get(k) ?? { left: 0, right: 0 };
    item.width = Math.max(PLACE.minWidth, Math.ceil(fit.width) + 2 * PLACE.labelPad);
    item.height = Math.max(
      PLACE.height,
      fit.lines.length * PLACE.lineHeight + 2 * PLACE.labelPad,
      (Math.max(e.left, e.right) + 1) * FLOW.port,
    );
  }

  // Columns stack their items, each centred on the tallest.
  const stack = (items: readonly Item[]): number =>
    items.reduce((s, it) => s + it.height, 0) + Math.max(0, items.length - 1) * FLOW.stackGap;
  const tallest = Math.max(...layers.map(stack));
  for (const items of layers) {
    let y = Math.round((tallest - stack(items)) / 2);
    for (const item of items) {
      item.y = y;
      y += item.height + FLOW.stackGap;
    }
  }

  // Connection points: spread along each edge, ordered by where the other end is.
  const points = new Map<string, number>();
  const centreY = (id: string): number => {
    const it = items.get(id) as Item;
    return it.y + it.height / 2;
  };
  const spread = (side: 'left' | 'right'): void => {
    for (const k of keys) {
      const item = items.get(k) as Item;
      const mine = hops
        .flatMap((hs, n) => hs.map((h, i) => ({ h, n, i })))
        .filter(({ h }) => (side === 'right' ? h[0] : h[1]) === k);
      mine.sort((a, b) => {
        const other = (x: typeof a): number => centreY(side === 'right' ? x.h[1] : x.h[0]);
        return other(a) - other(b) || a.n - b.n;
      });
      mine.forEach(({ n, i }, j) => {
        const y = item.y + Math.round(((j + 1) * item.height) / (mine.length + 1));
        points.set(`${n}.${i}.${side}`, y);
      });
    }
  };
  spread('right');
  spread('left');
  const yAt = (n: number, i: number, side: 'left' | 'right', id: string): number =>
    points.get(`${n}.${i}.${side}`) ?? Math.round(centreY(id));

  // A long connection's slots line up with where it arrives, or else where it leaves, when that
  // is near (half a stack gap keeps them clear of their neighbours): no small jogs.
  edges.forEach((e, n) => {
    if (!e.slots.length) return;
    const slots = e.slots.map((id) => items.get(id) as Item);
    const last = (hops[n]?.length ?? 1) - 1;
    for (const y of [yAt(n, last, 'left', e.right), yAt(n, 0, 'right', e.left)]) {
      if (slots.every((s) => Math.abs(s.y + s.height / 2 - y) <= FLOW.stackGap / 2)) {
        for (const s of slots) s.y = y - s.height / 2;
        break;
      }
    }
  });

  // Lanes: each hop that changes height turns in a lane of its own in its gap. Going down, the
  // one that starts higher turns further right; going up, the one that starts lower does; so
  // lines in a gap do not cross unless they must.
  interface Turn {
    readonly n: number;
    readonly i: number;
    readonly y0: number;
    readonly y1: number;
  }
  const prefer = (a: Turn, b: Turn): number => {
    const down = (t: Turn): number => (t.y1 > t.y0 ? 0 : 1);
    if (down(a) !== down(b)) return down(a) - down(b);
    return down(a) === 0 ? b.y0 - a.y0 || a.n - b.n : a.y0 - b.y0 || a.n - b.n;
  };
  // A line that leaves at the height another arrives at must turn left of it, or their
  // horizontal pieces would overlap.
  const before = (h: Turn, k: Turn): boolean => h !== k && Math.abs(h.y0 - k.y1) < L / 2;
  /** Moves where a hop arrives: a slot moves whole (so the next gap sees it); a point alone. */
  const arrive = (t: Turn, y: number): void => {
    const to = hops[t.n]?.[t.i]?.[1] as string;
    const item = items.get(to) as Item;
    if (item.slot) item.y += y - t.y1;
    else points.set(`${t.n}.${t.i}.left`, y);
  };
  const turns: Turn[][] = [];
  for (let g = 0; g < count - 1; g++) {
    for (let attempt = 0; ; attempt++) {
      const gap: Turn[] = [];
      hops.forEach((hs, n) =>
        hs.forEach(([from, to], i) => {
          if (layerOf(edges[n]?.left as string) + i !== g) return;
          const y0 = yAt(n, i, 'right', from);
          const y1 = yAt(n, i, 'left', to);
          if (y0 !== y1) gap.push({ n, i, y0, y1 });
        }),
      );
      // Place lanes in the preferred order, as the rule above allows.
      const left = gap.sort(prefer);
      const placed: Turn[] = [];
      let broken: [Turn, Turn] | undefined;
      while (left.length) {
        const i = left.findIndex((k) => !left.some((h) => before(h, k)));
        if (i < 0) {
          // Two lines swap heights, so the rule cannot hold both ways: take the first anyway,
          // and move where it arrives a lane away from where the other leaves.
          const k = left[0] as Turn;
          broken ??= [left.find((h) => before(h, k)) as Turn, k];
        }
        placed.push(...left.splice(Math.max(0, i), 1));
      }
      turns[g] = placed;
      if (!broken || attempt >= 3) break;
      const [h, k] = broken;
      const to = items.get(hops[k.n]?.[k.i]?.[1] as string) as Item;
      let y = h.y0 + (k.y1 >= h.y0 ? L : -L);
      if (!to.slot && (y < to.y + L / 2 || y > to.y + to.height - L / 2)) y = h.y0 + (k.y1 >= h.y0 ? -L : L);
      arrive(k, y);
    }
  }

  // Columns left to right; each gap wide enough for its lanes.
  const widths = layers.map((items) => Math.max(0, ...items.map((it) => it.width)));
  const gapWidth = turns.map((gap) => Math.max(FLOW.layerGap, (gap.length - 1) * L + 2 * FLOW.lanePad));
  const columnX: number[] = [];
  let x = 0;
  widths.forEach((w, l) => {
    columnX.push(x);
    for (const item of layers[l] ?? []) item.x = item.slot ? x : x + Math.round((w - item.width) / 2);
    x += w + (gapWidth[l] ?? 0);
  });
  const laneX = new Map<string, number>();
  turns.forEach((gap, l) => {
    const start = (columnX[l] ?? 0) + (widths[l] ?? 0);
    const first = start + Math.round(((gapWidth[l] ?? 0) - (gap.length - 1) * L) / 2);
    gap.forEach((t, j) => laneX.set(`${t.n}.${t.i}`, first + j * L));
  });

  // Draw: each edge left to right through its slots, then in the link's own direction.
  const m = FLOW.margin;
  const at = (p: Point): Point => ({ x: p.x + m, y: p.y + m });
  const segments: Segment[] = edges.map((e, n) => {
    const pts: Point[] = [];
    hops[n]?.forEach(([from, to], i) => {
      const a = items.get(from) as Item;
      const b = items.get(to) as Item;
      const l = layerOf(e.left) + i;
      const right = a.slot ? (columnX[l] ?? 0) + (widths[l] ?? 0) : a.x + a.width;
      const left = b.slot ? (columnX[l + 1] ?? 0) : b.x;
      const y0 = a.slot ? Math.round(centreY(from)) : yAt(n, i, 'right', from);
      const y1 = b.slot ? Math.round(centreY(to)) : yAt(n, i, 'left', to);
      if (a.slot) pts.push({ x: columnX[l] ?? 0, y: y0 });
      pts.push({ x: right, y: y0 });
      const lane = laneX.get(`${n}.${i}`);
      if (lane !== undefined) pts.push({ x: lane, y: y0 }, { x: lane, y: y1 });
      pts.push({ x: left, y: y1 });
    });
    const drawn = (e.reversed ? pts.reverse() : pts).map(at);
    return segment(e.link.id, 'wire', e.link.id, drawn, e.link.bidirectional, true);
  });

  const elements: Record<string, ElementBox> = {};
  for (const k of keys) {
    const it = items.get(k) as Item;
    const fit = fits.get(k) as ReturnType<typeof fitLabel>;
    elements[k] = {
      label: graph.nodes.get(k)?.label ?? k,
      lines: fit.lines,
      ...(fit.truncated ? { truncated: true as const } : {}),
      x: it.x + m,
      y: it.y + m,
      width: it.width,
      height: it.height,
      isContainer: false,
      badge: { x: it.x + m + it.width, y: it.y + m },
    };
  }
  return {
    diagramId: graph.diagramId,
    width: x + 2 * m,
    height: tallest + 2 * m,
    elements,
    segments,
    labels: [],
    junctions: [],
  };
}
