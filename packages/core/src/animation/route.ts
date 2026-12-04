/**
 * Routing (WBS 6.1.2; FR-62; `grammar-animation.md` §2.3; D-025, D-095). Finds the route a token
 * takes through a diagram's connections, at build time, so the browser only replays it (FR-71).
 *
 * - A route is a sequence of hops along links, each in a direction the link allows (`->` one
 *   way, `<->` both).
 * - "Shortest" is the drawn path length (AS-4): a wire's own length, or for a bus link, the two
 *   taps and the stretch of rail between them. A diagram that is not drawn counts hops.
 * - Routes whose lengths differ by less than `TIE` are equally short (D-095): a few pixels of
 *   port spacing must not decide which way a packet goes. Equally short routes without a way to
 *   choose are an error that lists them (DL0602); the first in declaration order is used.
 * - `via X, Y` routes through X, then Y, each leg the shortest. A `via` element that no route
 *   passes through is ignored (DL0604).
 * - No route at all is DL0601; a route that exists only against a one-way link is DL0603,
 *   naming that link.
 *
 * Search: exact distances to the target (Dijkstra over reversed arcs) bound a depth-first
 * enumeration of simple paths in declaration order, so only routes within the tie margin are
 * ever extended. A cap stops pathological diagrams from enumerating forever.
 */
import type { Diagnostic, DiagramLayout, Point, Signal, Transfer } from '../ast.js';
import { diagnostic } from '../diagnostics.js';
import type { Arc, DiagramGraph, GraphLink } from '../diagram/graph.js';

/** Routes closer in length than this are equally short (D-095), in layout units: one lane. */
export const TIE = 8;
/** Most candidate routes kept, and listed in DL0602. */
const MAX_ROUTES = 6;
/** Most partial routes explored for one leg. */
const MAX_STEPS = 20_000;

interface Hop {
  readonly link: string;
  readonly from: string;
  readonly to: string;
}

interface Route {
  /** Element keys from the source to the destination, including both. */
  readonly through: readonly string[];
  readonly hops: readonly Hop[];
  /** The drawn polyline, in travel order; empty when the diagram is not drawn. */
  readonly points: readonly Point[];
  /** The metric that chose the route: drawn length (AS-4), or hop count if not drawn. */
  readonly length: number;
}

interface RouteResult {
  /** Absent when the item cannot travel (DL0601, DL0603). */
  readonly route?: Route;
  readonly diagnostics: readonly Diagnostic[];
}

/** Arc lengths and drawn points for one diagram; built once and shared by every transfer. */
export class Router {
  private readonly links: ReadonlyMap<string, GraphLink>;
  private readonly cost = new Map<string, number>();
  private readonly drawn = new Map<string, readonly Point[]>();
  /** Incoming arcs per element, for distances to a target. */
  private readonly incoming = new Map<string, Arc[]>();

  constructor(
    private readonly graph: DiagramGraph,
    layout: DiagramLayout | undefined,
  ) {
    this.links = new Map(graph.links.map((l) => [l.id, l]));
    const segments = new Map(layout?.segments.map((s) => [s.id, s]));
    for (const arcs of graph.arcs.values()) {
      for (const arc of arcs) {
        const into = this.incoming.get(arc.to) ?? [];
        into.push(arc);
        this.incoming.set(arc.to, into);
        const points = layout ? arcPoints(graph, segments, this.links.get(arc.link), arc) : undefined;
        if (points) this.drawn.set(key(arc), points);
        this.cost.set(key(arc), points ? polylineLength(points) : 1);
      }
    }
  }

  /** Routes a transfer or signal. `knows` is not needed: binding has dropped unknown names. */
  route(item: Transfer | Signal): RouteResult {
    const diagnostics: Diagnostic[] = [];
    const from = item.from.key;
    const to = item.to.key;
    if (!this.graph.nodes.has(from) || !this.graph.nodes.has(to)) return { diagnostics };
    if (from === to) return { route: { through: [from], hops: [], points: [], length: 0 }, diagnostics };

    // Waypoints: each `via` must lie on some route between its neighbours, else it is ignored.
    const stops = [from];
    const vias = item.via.filter((v) => this.graph.nodes.has(v.key));
    vias.forEach((v, i) => {
      const next = vias[i + 1]?.key ?? to;
      const prev = stops.at(-1) as string;
      if (v.key === prev || v.key === next || (this.reaches(prev, v.key) && this.reaches(v.key, next))) {
        if (v.key !== prev) stops.push(v.key);
        return;
      }
      diagnostics.push(
        diagnostic(
          'DL0604',
          `\`${v.text}\` is not on any route from \`${item.from.text}\` to \`${item.to.text}\`; \`via\` ignored`,
          v.span,
          { suggestion: `name an element between \`${item.from.text}\` and \`${item.to.text}\`` },
        ),
      );
    });
    if (stops.at(-1) !== to) stops.push(to);

    const legs: Route[] = [];
    for (let i = 1; i < stops.length; i++) {
      const a = stops[i - 1] as string;
      const b = stops[i] as string;
      const candidates = this.shortest(a, b);
      const first = candidates[0];
      if (!first) {
        diagnostics.push(this.noRoute(item, a, b));
        return { diagnostics };
      }
      if (candidates.length > 1) diagnostics.push(this.ambiguous(item, candidates, vias.length > 0));
      legs.push(first);
    }
    return { route: join(legs), diagnostics };
  }

  /** Every simple route from `a` to `b` within `TIE` of the shortest, in declaration order. */
  private shortest(a: string, b: string): Route[] {
    const dist = this.distancesTo(b);
    const best = dist.get(a);
    if (best === undefined) return [];
    const tie = this.drawn.size > 0 ? TIE : 0.5;
    const limit = best + tie;
    const found: Route[] = [];
    const path = [a];
    const hops: Hop[] = [];
    let steps = 0;
    const visit = (at: string, sofar: number): void => {
      if (found.length >= MAX_ROUTES || ++steps > MAX_STEPS) return;
      if (at === b) {
        found.push(this.make(path, hops, sofar));
        return;
      }
      for (const arc of this.graph.arcs.get(at) ?? []) {
        if (path.includes(arc.to)) continue;
        const rest = dist.get(arc.to);
        const len = sofar + (this.cost.get(key(arc)) as number);
        if (rest === undefined || len + rest >= limit) continue;
        path.push(arc.to);
        hops.push({ link: arc.link, from: arc.from, to: arc.to });
        visit(arc.to, len);
        path.pop();
        hops.pop();
      }
    };
    visit(a, 0);
    return found; // in declaration order: the first is the one used
  }

  private make(path: readonly string[], hops: readonly Hop[], length: number): Route {
    const points: Point[] = [];
    for (const h of hops) points.push(...(this.drawn.get(key(h)) ?? []));
    return { through: [...path], hops: [...hops], points, length };
  }

  /** Shortest distance from every element to `target` along allowed directions. */
  private distancesTo(target: string): Map<string, number> {
    const dist = new Map<string, number>([[target, 0]]);
    const done = new Set<string>();
    for (;;) {
      let at: string | undefined;
      let d = Infinity;
      for (const [k, v] of dist) if (!done.has(k) && v < d) [at, d] = [k, v];
      if (at === undefined) return dist;
      done.add(at);
      for (const arc of this.incoming.get(at) ?? []) {
        const nd = d + (this.cost.get(key(arc)) as number);
        if (nd < (dist.get(arc.from) ?? Infinity)) dist.set(arc.from, nd);
      }
    }
  }

  private reaches(a: string, b: string): boolean {
    return this.distancesTo(b).has(a);
  }

  /** DL0603 when a route exists ignoring directions, naming the first link used the wrong way; else DL0601. */
  private noRoute(item: Transfer | Signal, a: string, b: string): Diagnostic {
    const wrong = this.againstDirection(a, b);
    const label = (k: string): string => this.graph.nodes.get(k)?.label ?? k;
    if (wrong) {
      const bus = wrong.bus === undefined ? undefined : this.graph.buses.find((x) => x.key === wrong.bus);
      const connection = bus ? `${bus.label} bus` : 'wire';
      return diagnostic(
        'DL0603',
        `\`${connection}\` only goes \`${label(wrong.from)} → ${label(wrong.to)}\``,
        item.span,
        { suggestion: `make it two-way with \`<->\`, or send the value the way the connection goes` },
      );
    }
    return diagnostic('DL0601', `no route from \`${label(a)}\` to \`${label(b)}\``, item.span, {
      suggestion: `connect them with a \`wire\` or a \`bus\` in the diagram`,
    });
  }

  /** On the fewest-hops route that ignores directions, the first link travelled against its direction. */
  private againstDirection(a: string, b: string): GraphLink | undefined {
    const back = new Map<string, { prev: string; link: GraphLink }>();
    const queue = [a];
    const seen = new Set([a]);
    while (queue.length > 0) {
      const at = queue.shift() as string;
      if (at === b) break;
      for (const l of this.graph.links) {
        const next = l.from === at ? l.to : l.to === at ? l.from : undefined;
        if (next === undefined || seen.has(next)) continue;
        seen.add(next);
        back.set(next, { prev: at, link: l });
        queue.push(next);
      }
    }
    if (!seen.has(b)) return undefined;
    const path: { from: string; link: GraphLink }[] = [];
    for (let at = b; at !== a;) {
      const step = back.get(at) as { prev: string; link: GraphLink };
      path.unshift({ from: step.prev, link: step.link });
      at = step.prev;
    }
    return path.find((p) => !p.link.bidirectional && p.link.from !== p.from)?.link;
  }

  private ambiguous(item: Transfer | Signal, routes: readonly Route[], hasVia: boolean): Diagnostic {
    const label = (k: string): string => this.graph.nodes.get(k)?.label ?? k;
    const list = routes.map((r) => r.through.map(label).join(' → ')).join('; ');
    // A `via` that picks the first route: its first element that some other route avoids.
    const first = routes[0]?.through.slice(1, -1) ?? [];
    const pick = first.find((k) => routes.slice(1).some((r) => !r.through.includes(k)));
    const hint = pick ? `add \`via ${label(pick)}\`` : 'add `via`';
    return diagnostic(
      'DL0602',
      `${routes.length} equally short routes from \`${item.from.text}\` to \`${item.to.text}\`: ${list}; ${hasVia ? 'add another `via`' : 'add `via`'}`,
      item.span,
      { suggestion: `${hint} to choose; the first route is used` },
    );
  }
}

const key = (arc: { link: string; from: string }): string => `${arc.link}\n${arc.from}`;

/** The drawn polyline of one hop, in travel order, or undefined if it is not drawn. */
function arcPoints(
  graph: DiagramGraph,
  segments: ReadonlyMap<string, { readonly points: readonly Point[] }>,
  link: GraphLink | undefined,
  arc: Arc,
): readonly Point[] | undefined {
  if (!link) return undefined;
  const forward = arc.from === link.from;
  const own = segments.get(link.id); // a wire, or a bus link drawn as a wire (flow, DL0413)
  if (own) return forward ? own.points : [...own.points].reverse();
  const bus = graph.buses.find((b) => b.key === link.bus);
  if (!bus) return undefined;
  const tap = (k: string) => segments.get(`t${bus.rail}.${bus.taps.indexOf(k)}`)?.points;
  const out = tap(arc.from); // element to rail
  const back = tap(arc.to);
  if (!out || !back) return undefined;
  return [...out, ...[...back].reverse()];
}

function polylineLength(points: readonly Point[]): number {
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1] as Point;
    const b = points[i] as Point;
    length += Math.hypot(a.x - b.x, a.y - b.y);
  }
  return length;
}

/** Legs joined into one route; a leg starts where the last ended. */
function join(legs: readonly Route[]): Route {
  const through: string[] = [];
  const hops: Hop[] = [];
  const points: Point[] = [];
  let length = 0;
  legs.forEach((leg, i) => {
    through.push(...(i === 0 ? leg.through : leg.through.slice(1)));
    hops.push(...leg.hops);
    points.push(...leg.points);
    length += leg.length;
  });
  return { through, hops, points, length };
}
