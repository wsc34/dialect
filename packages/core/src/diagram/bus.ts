/**
 * Bus template, rails, taps and wires (WBS 5.2.2, FR-52, ADR 003, D-086). Turns a placement
 * into the drawable `DiagramLayout`:
 *
 * - **Buses** are horizontal rails below everything, in declared order. Each element on a bus
 *   drops a vertical tap onto its rail, from a point on its bottom edge; taps are spread along
 *   the edge in rail order. A one-way bus has an arrowhead where a tap meets a destination; a
 *   two-way bus has none, and a drawn two-way mark after its label (D-107). The label sits at the rail's left end. If a
 *   later rail's tap would run through it, the rail is extended past that tap.
 * - **Wires** between neighbours in a row are straight. Other wires between siblings in a row
 *   go over the top in lanes, assigned greedily by span. Any other wire leaves both ends from
 *   their bottom edges and joins them in lanes under the row (and down a gutter, between rows),
 *   so no line ever crosses a container's label. A wire between a container and something in it
 *   ends on the container's bottom edge, from inside.
 * - **Lines that meet a lower row** jog into the gutter beside their column and continue down
 *   it (wrapped rows, ADR 003).
 *
 * Parallel lines are a lane (8 px) apart; lanes are packed as intervals. Placement makes room
 * for them (`Reservations`); layout repeats until the room it reserved is enough. Lines may
 * cross (the renderer draws a halo), but never run along each other or through an element
 * that is not one of their ends' containers. Deterministic (NFR-09).
 */
import type { BusLabel, DiagramLayout, ElementBox, Point, Segment } from '../ast.js';
import { BADGE_CORNER } from '../runtime/badge.js';
import { ancestors, type DiagramGraph, type GraphLink } from './graph.js';
import { fitLabel, measure } from './labels.js';
import { PLACE, placeBus, type Grid, type PlacedBox, type Placement, type Reservations } from './place.js';
import { segment } from './segment.js';

export const BUS = {
  /** First rail below the elements, then each rail below the last. */
  railGap: 40,
  railStep: 28,
  /** A rail runs this far past its outermost taps. */
  overhang: 16,
  labelSize: 13,
  labelHeight: 16,
  /** Widest a bus label is drawn (5.2.3). */
  maxLabel: 160,
  /** Between a label and its rail. */
  labelGap: 8,
  /** Around the whole drawing, for value badges and halos. */
  margin: 16,
  /** Passes before giving up on making room (each pass only adds room, so it settles fast). */
  maxPasses: 6,
} as const;

const L = PLACE.lane;
/**
 * Lanes left free between an element's top and the first over-the-top lane, so a value badge
 * (which overhangs the top by 8.5 px) never covers a wire (A4-02): the first lane is 16 px up.
 */
const OVER_CLEAR = 1;
/**
 * Room for the two-way mark after a bus label: a 4 px gap and a 10 px drawn mark (D-107). It is
 * drawn, not typed, because no bundled face has U+21C4.
 */
export const TWO_WAY_MARK = 14;

type Edge = 'top' | 'bottom';

/** A connection point an element needs on one of its edges. */
interface PortRequest {
  readonly owner: string;
  /**
   * Position along the edge, left to right: wires heading left, then taps in rail order, then
   * wires heading right. Within each wire group lines nest, so they need not cross: heading left,
   * the nearest target is leftmost; heading right, the farthest.
   */
  readonly order: readonly [tier: number, rank: number];
}

class Channels {
  private readonly lanes = new Map<string, [number, number][][]>();

  /** The first lane of `key` free over [lo, hi], with a lane of clearance; claims it. */
  take(key: string, lo: number, hi: number): number {
    const lanes = this.lanes.get(key) ?? [];
    this.lanes.set(key, lanes);
    let k = lanes.findIndex((spans) => spans.every(([a, b]) => lo >= b + L || hi <= a - L));
    if (k < 0) {
      k = lanes.length;
      lanes.push([]);
    }
    (lanes[k] as [number, number][]).push([lo, hi]);
    return k;
  }

  count(key: string): number {
    return this.lanes.get(key)?.length ?? 0;
  }

  keys(): IterableIterator<string> {
    return this.lanes.keys();
  }
}

const laneKey = (side: 'above' | 'below' | 'gutter', owner: string, i: number): string =>
  `${side}\n${owner}\n${i}`;

export interface LayoutOptions {
  /** Measure labels for an unknown system face (`--system-fonts`, D-077). */
  readonly systemFonts?: boolean;
}

export function layoutBus(graph: DiagramGraph, options: LayoutOptions = {}): DiagramLayout {
  let reserved: Required<Counts> = { lanes: new Map(), ports: new Map() };
  for (let pass = 0; ; pass++) {
    const reserve: Reservations = {
      above: (o, r) => reserved.lanes.get(laneKey('above', o, r)) ?? 0,
      below: (o, r) => reserved.lanes.get(laneKey('below', o, r)) ?? 0,
      gutter: (o, c) => reserved.lanes.get(laneKey('gutter', o, c)) ?? 0,
      ports: (k) => reserved.ports.get(k) ?? 0,
    };
    const place = placeBus(graph, reserve, options);
    const { layout, counts } = route(graph, place, options.systemFonts ?? false);
    const grown = grow(reserved, counts);
    if (!grown || pass + 1 >= BUS.maxPasses) return layout;
    reserved = grown;
  }
}

interface Counts {
  readonly lanes: Map<string, number>;
  readonly ports: Map<string, number>;
}

/** `reserved` raised to cover `needed`, or undefined if it already does. */
function grow(reserved: Counts, needed: Counts): Counts | undefined {
  let changed = false;
  const lanes = new Map(reserved.lanes);
  const ports = new Map(reserved.ports);
  for (const [k, n] of needed.lanes) {
    if (n > (lanes.get(k) ?? 0)) {
      lanes.set(k, n);
      changed = true;
    }
  }
  for (const [k, n] of needed.ports) {
    if (n > (ports.get(k) ?? 0)) {
      ports.set(k, n);
      changed = true;
    }
  }
  return changed ? { lanes, ports } : undefined;
}

function route(
  graph: DiagramGraph,
  place: Placement,
  systemFonts: boolean,
): { layout: DiagramLayout; counts: Counts } {
  const box = (k: string): PlacedBox => place.boxes.get(k) as PlacedBox;
  const parentOf = (k: string): string => graph.nodes.get(k)?.parent ?? '';
  const gridOf = (owner: string): Grid => place.grids.get(owner) as Grid;
  const cell = (k: string): { grid: Grid; row: number; col: number } => {
    const grid = gridOf(parentOf(k));
    const row = grid.rows.findIndex((r) => r.includes(k));
    return { grid, row, col: (grid.rows[row] as readonly string[]).indexOf(k) };
  };
  const bottom = (b: PlacedBox): number => b.y + b.height;
  const centre = (b: PlacedBox): number => b.x + b.width / 2;
  const channels = new Channels();

  // --- 1. Plan every wire, and the connection points each element needs. ---------------------
  type WirePlan =
    | { kind: 'straight'; link: GraphLink }
    | { kind: 'over'; link: GraphLink; owner: string; row: number }
    | { kind: 'under'; link: GraphLink; owner: string }
    | { kind: 'into'; link: GraphLink; inner: string; outer: string };
  const ports = new Map<string, Map<Edge, PortRequest[]>>();
  const request = (k: string, edge: Edge, req: PortRequest): void => {
    const byEdge = ports.get(k) ?? new Map<Edge, PortRequest[]>();
    ports.set(k, byEdge);
    const list = byEdge.get(edge) ?? [];
    byEdge.set(edge, list);
    list.push(req);
  };

  const towards = (k: string, other: string): readonly [number, number] => {
    const target = centre(box(other));
    return [target < centre(box(k)) ? 0 : 2, -target];
  };

  const plans: WirePlan[] = [];
  for (const link of graph.links) {
    if (link.kind !== 'wire') continue;
    const { from, to } = link;
    if (ancestors(graph, to).includes(from) || ancestors(graph, from).includes(to)) {
      const [inner, outer] = ancestors(graph, to).includes(from) ? [to, from] : [from, to];
      plans.push({ kind: 'into', link, inner, outer });
      request(inner, 'bottom', { owner: link.id, order: towards(inner, outer) });
      continue;
    }
    const chainA = [from, ...ancestors(graph, from)];
    const chainB = [to, ...ancestors(graph, to)];
    const common = chainA.find((k) => chainB.includes(k));
    const owner = common ?? '';
    const a = chainA[chainA.indexOf(owner) - 1] ?? (chainA.at(-1) as string);
    const b = chainB[chainB.indexOf(owner) - 1] ?? (chainB.at(-1) as string);
    const ca = cell(a);
    const cb = cell(b);
    if (a === from && b === to && ca.row === cb.row) {
      if (Math.abs(ca.col - cb.col) === 1) {
        plans.push({ kind: 'straight', link });
      } else {
        plans.push({ kind: 'over', link, owner, row: ca.row });
        request(from, 'top', { owner: link.id, order: towards(from, to) });
        request(to, 'top', { owner: link.id, order: towards(to, from) });
      }
      continue;
    }
    plans.push({ kind: 'under', link, owner });
    request(from, 'bottom', { owner: link.id, order: towards(from, to) });
    request(to, 'bottom', { owner: link.id, order: towards(to, from) });
  }
  for (const bus of graph.buses) {
    // Taps sit between wires heading left and wires heading right, in rail order.
    for (const k of bus.taps) {
      request(k, 'bottom', { owner: `bus\n${bus.key}`, order: [1, bus.rail] });
    }
  }

  // --- 2. Connection points and walks, deepest elements first. -------------------------------
  // A line from inside a container crosses its edge; the container's own points keep clear.
  const crossings = new Map<string, number[]>();
  const cross = (k: string, edge: Edge, x: number): void => {
    const key = `${k}\n${edge}`;
    crossings.set(key, [...(crossings.get(key) ?? []), x]);
  };
  const portX = new Map<string, number>(); // `${element}\n${owner}` -> x
  const portCount = new Map<string, number>();

  /** Free points on an edge: nearest to even spacing, a lane from each other and the corners. */
  const choose = (b: PlacedBox, edge: Edge, n: number, taken: readonly number[]): number[] => {
    const out: number[] = [];
    const lo = b.x + L;
    // The top edge's right-hand corner belongs to the value badge (D-097).
    const end = edge === 'top' ? b.x + b.width - BADGE_CORNER : b.x + b.width;
    const hi = Math.max(lo, end - L);
    const span = Math.max(L, end - b.x);
    for (let i = 0; i < n; i++) {
      const ideal = Math.round(b.x + (span * (i + 1)) / (n + 1));
      const used = [...taken, ...out];
      let x = ideal;
      for (let d = 0; d <= b.width; d++) {
        const tries = [ideal + d, ideal - d].filter((t) => t >= lo && t <= hi);
        const free = tries.find((t) => used.every((u) => Math.abs(u - t) >= L));
        if (free !== undefined) {
          x = free;
          break;
        }
      }
      out.push(x);
    }
    return out;
  };

  interface Walk {
    readonly points: Point[];
    readonly x: number;
    /** The element the walk last left, and so the row the line is now under. */
    readonly last: string;
  }

  /**
   * Down from (x, bottom of `from`), out through each container, until the line is under the
   * element whose parent is `stop` (`null`: under the top level). A line that would run into a
   * lower row of a grid jogs into the gutter beside its column first; with `clear`, that is also
   * done in `stop`'s own grid.
   */
  const descend = (from: string, x0: number, stop: string | null, clear = false): Walk => {
    const points: Point[] = [{ x: x0, y: bottom(box(from)) }];
    let x = x0;
    let cur = from;
    for (;;) {
      const parent = parentOf(cur);
      if (parent === stop && !clear) return { points, x, last: cur };
      const { grid, row, col } = cell(cur);
      const blocked = grid.rows.slice(row + 1).some((r) => r[col] !== undefined);
      if (blocked) {
        const cols = grid.colLeft.length;
        const g = col < cols - 1 ? col : col - 1;
        const under = grid.rowBottom[row] as number;
        const gx =
          (grid.colRight[g] as number) +
          L * (channels.take(laneKey('gutter', grid.owner, g), under, grid.bottom) + 1);
        const jy =
          under +
          L * (channels.take(laneKey('below', grid.owner, row), Math.min(x, gx), Math.max(x, gx)) + 1);
        points.push({ x, y: jy }, { x: gx, y: jy });
        x = gx;
      }
      if (parent === stop || parent === '') return { points, x, last: cur };
      cross(parent, 'bottom', x);
      cur = parent;
    }
  };

  const order = [...graph.nodes.values()].sort((p, q) => q.depth - p.depth || p.index - q.index);
  const walks = new Map<string, Walk>(); // `${element}\n${owner}` -> walk
  for (const node of order) {
    const b = box(node.key);
    const byEdge = ports.get(node.key);
    for (const edge of ['bottom', 'top'] as const) {
      const reqs = [...(byEdge?.get(edge) ?? [])].sort(
        (p, q) => p.order[0] - q.order[0] || p.order[1] - q.order[1],
      );
      const taken = crossings.get(`${node.key}\n${edge}`) ?? [];
      // Room for every point, two lanes for each line that crosses the edge and, on a top edge
      // with points, the badge's corner (D-097).
      const corner = edge === 'top' && reqs.length > 0 ? Math.ceil(BADGE_CORNER / L) : 0;
      portCount.set(
        node.key,
        Math.max(portCount.get(node.key) ?? 0, reqs.length + 2 * taken.length + corner),
      );
      if (reqs.length === 0) continue;
      const xs = choose(b, edge, reqs.length, taken);
      reqs.forEach((req, i) => portX.set(`${node.key}\n${req.owner}`, xs[i] as number));
    }
    for (const req of byEdge?.get('bottom') ?? []) {
      const x = portX.get(`${node.key}\n${req.owner}`) as number;
      const plan = plans.find((p) => p.link.id === req.owner);
      let walk: Walk;
      if (plan?.kind === 'under') {
        walk = descend(node.key, x, plan.owner);
      } else if (plan?.kind === 'into') {
        // Ends on the outer element's bottom edge, from inside: its own points keep clear of it.
        walk = descend(node.key, x, plan.outer, true);
        cross(plan.outer, 'bottom', walk.x);
      } else {
        walk = descend(node.key, x, null);
      }
      walks.set(`${node.key}\n${req.owner}`, walk);
    }
  }

  // --- 3. Wires. ------------------------------------------------------------------------------
  const segments: Segment[] = [];
  const wireSegments = new Map<string, Segment>();
  const addWire = (link: GraphLink, points: Point[]): void => {
    const seg = segment(link.id, 'wire', link.id, points, link.bidirectional, true);
    wireSegments.set(link.id, seg);
  };
  // Lanes go to the shortest spans first, so nested spans do not cross.
  const span = (p: WirePlan): number => Math.abs(centre(box(p.link.from)) - centre(box(p.link.to)));
  const byLane = plans
    .map((p, i) => ({ p, i }))
    .sort((a, b) => span(a.p) - span(b.p) || a.i - b.i)
    .map((a) => a.p);
  for (const plan of byLane) {
    const { link } = plan;
    const A = box(link.from);
    const B = box(link.to);
    if (plan.kind === 'straight') {
      const [left, right] = A.x < B.x ? [A, B] : [B, A];
      const y = Math.max(A.y, B.y) + Math.min(A.height, B.height) / 2;
      const pts = [
        { x: left.x + left.width, y },
        { x: right.x, y },
      ];
      addWire(link, left === A ? pts : pts.reverse());
    } else if (plan.kind === 'over') {
      const grid = gridOf(plan.owner);
      const xa = portX.get(`${link.from}\n${link.id}`) as number;
      const xb = portX.get(`${link.to}\n${link.id}`) as number;
      const k = channels.take(laneKey('above', plan.owner, plan.row), Math.min(xa, xb), Math.max(xa, xb));
      const y = (grid.rowTop[plan.row] as number) - L * (k + 1 + OVER_CLEAR);
      addWire(link, [
        { x: xa, y: A.y },
        { x: xa, y },
        { x: xb, y },
        { x: xb, y: B.y },
      ]);
    } else if (plan.kind === 'into') {
      const walk = walks.get(`${plan.inner}\n${link.id}`) as Walk;
      const outer = box(plan.outer);
      const pts = [...walk.points, { x: walk.x, y: bottom(outer) }];
      addWire(link, plan.inner === link.from ? pts : pts.reverse());
    } else {
      const wa = walks.get(`${link.from}\n${link.id}`) as Walk;
      const wb = walks.get(`${link.to}\n${link.id}`) as Walk;
      const grid = gridOf(plan.owner);
      const ra = cell(wa.last).row;
      const rb = cell(wb.last).row;
      const lane = (row: number, lo: number, hi: number): number =>
        (grid.rowBottom[row] as number) +
        L * (channels.take(laneKey('below', plan.owner, row), Math.min(lo, hi), Math.max(lo, hi)) + 1);
      let middle: Point[];
      if (ra === rb) {
        const y = lane(ra, wa.x, wb.x);
        middle = [
          { x: wa.x, y },
          { x: wb.x, y },
        ];
      } else {
        // Down the gutter nearest both ends, from the upper row's lane to the lower row's.
        const gutters = grid.colRight
          .slice(0, -1)
          .map((r, g) => ({ g, mid: (r + (grid.colLeft[g + 1] as number)) / 2 }));
        const best = gutters.reduce((p, q) =>
          Math.abs(q.mid - wa.x) + Math.abs(q.mid - wb.x) < Math.abs(p.mid - wa.x) + Math.abs(p.mid - wb.x)
            ? q
            : p,
        );
        const [upper, lower] = ra < rb ? [ra, rb] : [rb, ra];
        const gx =
          (grid.colRight[best.g] as number) +
          L *
            (channels.take(
              laneKey('gutter', plan.owner, best.g),
              grid.rowBottom[upper] as number,
              grid.rowBottom[lower] as number,
            ) +
              1);
        const ya = lane(ra, wa.x, gx);
        const yb = lane(rb, gx, wb.x);
        middle = [
          { x: wa.x, y: ya },
          { x: gx, y: ya },
          { x: gx, y: yb },
          { x: wb.x, y: yb },
        ];
      }
      addWire(link, [...wa.points, ...middle, ...[...wb.points].reverse()]);
    }
  }
  for (const link of graph.links) {
    const seg = wireSegments.get(link.id);
    if (seg) segments.push(seg);
  }

  // --- 4. Buses: rails, taps, labels. ---------------------------------------------------------
  const floor = place.grids.get('')?.bottom ?? 0;
  const railY = (rail: number): number => floor + BUS.railGap + rail * BUS.railStep;
  const tapX = new Map<string, number>(); // `${bus}\n${element}` -> x at the rail
  const taps: Segment[] = [];
  const junctions: Point[] = [];
  for (const bus of graph.buses) {
    const twoWay = bus.links.some((id) => graph.links.find((l) => l.id === id)?.bidirectional);
    const destinations = new Set(
      bus.links
        .map((id) => graph.links.find((l) => l.id === id)?.to)
        .filter((k): k is string => k !== undefined),
    );
    const y = railY(bus.rail);
    bus.taps.forEach((k, i) => {
      const walk = walks.get(`${k}\nbus\n${bus.key}`) as Walk;
      tapX.set(`${bus.key}\n${k}`, walk.x);
      const pts = [...walk.points, { x: walk.x, y }];
      taps.push(segment(`t${bus.rail}.${i}`, 'bus-tap', bus.key, pts, !twoWay && destinations.has(k), false));
      junctions.push({ x: walk.x, y });
    });
  }
  const labels: BusLabel[] = [];
  const rails: Segment[] = [];
  for (const bus of graph.buses) {
    const twoWay = bus.links.some((id) => graph.links.find((l) => l.id === id)?.bidirectional);
    const xs = bus.taps.map((k) => tapX.get(`${bus.key}\n${k}`) as number);
    const y = railY(bus.rail);
    let x0 = Math.min(...xs) - BUS.overhang;
    const x1 = Math.max(...xs) + BUS.overhang;
    // Fitted to one line; a two-way mark is kept even when the name is cut.
    const m = { size: BUS.labelSize, weight: 600, systemFonts } as const;
    const mark = twoWay ? TWO_WAY_MARK : 0;
    const fit = fitLabel(bus.label, BUS.maxLabel - mark, 1, m);
    const text = fit.lines[0] ?? '';
    const width = Math.ceil(measure(text, m)) + mark;
    // Taps of later rails pass this rail's height; the label must not sit on one.
    const later = graph.buses
      .filter((b) => b.rail > bus.rail)
      .flatMap((b) => b.taps.map((k) => tapX.get(`${b.key}\n${k}`) as number));
    for (;;) {
      const right = x0 - BUS.labelGap;
      const hit = later.filter((x) => x > right - width - L && x < right + L);
      if (hit.length === 0) break;
      x0 = Math.min(...hit) - BUS.overhang;
    }
    labels.push({
      bus: bus.key,
      text,
      label: bus.label,
      ...(fit.truncated ? { truncated: true as const } : {}),
      ...(twoWay ? { twoWay: true as const } : {}),
      x: x0 - BUS.labelGap - width,
      y: y - BUS.labelHeight / 2,
      width,
      height: BUS.labelHeight,
    });
    rails.push(
      segment(
        `r${bus.rail}`,
        'bus-rail',
        bus.key,
        [
          { x: x0, y },
          { x: x1, y },
        ],
        false,
        false,
      ),
    );
  }
  segments.push(...rails, ...taps);

  // --- 5. Bounds, margin, output. -------------------------------------------------------------
  const boxes = [...place.boxes.values()];
  const minX = Math.min(0, ...labels.map((l) => l.x));
  const maxX = Math.max(
    place.width,
    ...labels.map((l) => l.x + l.width),
    ...segments.flatMap((s) => s.points.map((p) => p.x)),
  );
  const maxY = Math.max(
    place.height,
    ...segments.flatMap((s) => s.points.map((p) => p.y)),
    ...labels.map((l) => l.y + l.height),
  );
  const dx = BUS.margin - minX;
  const dy = BUS.margin;
  const at = (p: Point): Point => ({ x: p.x + dx, y: p.y + dy });
  const elements: Record<string, ElementBox> = {};
  for (const b of boxes) {
    elements[b.key] = {
      label: b.label,
      lines: b.lines,
      ...(b.truncated ? { truncated: true as const } : {}),
      x: b.x + dx,
      y: b.y + dy,
      width: b.width,
      height: b.height,
      isContainer: b.isContainer,
      badge: { x: b.x + dx + b.width, y: b.y + dy },
    };
  }

  const counts: Counts = { lanes: new Map(), ports: new Map() };
  for (const k of channels.keys()) {
    counts.lanes.set(k, channels.count(k) + (k.startsWith('above\n') ? OVER_CLEAR : 0));
  }
  for (const [k, n] of portCount) if (n > 0) counts.ports.set(k, n);

  return {
    counts,
    layout: {
      diagramId: graph.diagramId,
      width: maxX - minX + 2 * BUS.margin,
      height: (boxes.length === 0 ? 0 : maxY) + 2 * BUS.margin,
      elements,
      segments: segments.map((s) => ({ ...s, points: s.points.map(at) })),
      labels: labels.map((l) => ({ ...l, x: l.x + dx, y: l.y + dy })),
      junctions: junctions.map(at),
    },
  };
}
