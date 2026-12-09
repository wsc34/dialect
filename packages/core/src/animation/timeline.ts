/**
 * Timeline precompute (WBS 6.1.3; FR-65, FR-68, FR-71; ADR 004). Everything the player needs,
 * worked out at build time, so the browser only replays it: per step, the caption, the tokens
 * (label, destination, the corner points of the route and each corner's keyframe offset), the
 * highlights and the state afterwards.
 *
 * Routing (6.1.2) runs first: an item with no route is dropped (DL0601, DL0603), so it neither
 * travels nor changes the state (6.1.1). Diagnostics from both are returned for the binding
 * pass to report.
 */
import type {
  AnimationBlock,
  Diagnostic,
  DiagramBlock,
  Point,
  Signal,
  Timeline,
  TimelineData,
  TimelineStep,
  Token,
  Transfer,
} from '../ast.js';
import { buildGraph } from '../diagram/graph.js';
import { layoutOf } from '../diagram/layout.js';
import { Router } from './route.js';
import { runSteps } from './state.js';

/** Builds routers once per diagram and timelines from them. */
export class TimelineBuilder {
  private readonly routers = new Map<string, Router>();

  /** The timeline of `animation` on `diagram`; `name` is its control group's label (FR-61). */
  build(
    animation: AnimationBlock,
    diagram: DiagramBlock,
    name: string,
  ): { timeline: Timeline; diagnostics: Diagnostic[] } {
    let router = this.routers.get(diagram.id);
    if (!router) {
      const graph = buildGraph(diagram);
      router = new Router(graph, layoutOf(graph));
      this.routers.set(diagram.id, router);
    }
    const known = new Set(diagram.elements.map((e) => e.name.key));
    const knows = (key: string): boolean => known.has(key);

    const diagnostics: Diagnostic[] = [];
    const routes = new Map<Transfer | Signal, ReturnType<Router['route']>>();
    for (const step of animation.steps) {
      for (const item of step.items) {
        if (item.kind !== 'transfer' && item.kind !== 'signal') continue;
        if (![item.from, item.to, ...item.via].every((n) => knows(n.key))) continue; // DL0503
        const r = router.route(item);
        routes.set(item, r);
        diagnostics.push(...r.diagnostics);
      }
    }
    const run = runSteps(
      animation.start,
      animation.steps,
      knows,
      (item) => routes.get(item)?.route !== undefined,
    );
    diagnostics.push(...run.diagnostics);

    const steps: TimelineStep[] = run.steps.map((result, s) => {
      const items = animation.steps[s]?.items ?? [];
      const tokens: Token[] = keepApart(
        result.tokens.map((t) => {
          const route = routes.get(items[t.item] as Transfer | Signal)?.route;
          const { points, offsets, length } = keyframes(route?.points ?? []);
          return { kind: t.kind, label: t.label, from: t.from, to: t.to, points, offsets, length };
        }),
      );
      return {
        caption: result.caption,
        summary: result.summary,
        tokens,
        highlights: result.highlights,
        after: result.after,
      };
    });
    return {
      timeline: {
        animationId: animation.id,
        diagramId: diagram.id,
        name,
        durationMs: animation.durationMs,
        holdMs: animation.holdMs,
        start: run.start,
        steps,
        playable: true,
      },
      diagnostics,
    };
  }
}

/** The compact form the runtime reads (`TimelineData`), as JSON. */
export function serialiseTimeline(t: Timeline): string {
  const data: TimelineData = {
    v: 1,
    start: t.start,
    steps: t.steps.map((s) => ({
      caption: s.caption,
      highlights: s.highlights,
      after: s.after,
      tokens: s.tokens.map((k) => ({
        k: k.kind === 'transfer' ? 't' : 's',
        label: k.label,
        from: k.from,
        to: k.to,
        points: k.points.map((p) => [p.x, p.y] as const),
        offsets: k.offsets,
      })),
    })),
  };
  return JSON.stringify(data);
}

/** Corner points only, rounded to 2 decimals, with each corner's offset along the route. */
export function keyframes(raw: readonly Point[]): { points: Point[]; offsets: number[]; length: number } {
  const round = (v: number): number => Math.round(v * 100) / 100;
  const points: Point[] = [];
  for (const p of raw.map((q) => ({ x: round(q.x), y: round(q.y) }))) {
    const last = points.at(-1);
    if (last && last.x === p.x && last.y === p.y) continue;
    const prev = points.at(-2);
    // Drop a point in the middle of a straight run (same direction on both sides).
    if (prev && last && collinear(prev, last, p)) points.pop();
    points.push(p);
  }
  const cumulative = [0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1] as Point;
    const b = points[i] as Point;
    cumulative.push((cumulative[i - 1] as number) + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const length = cumulative.at(-1) ?? 0;
  if (points.length < 2 || length === 0) return { points: [], offsets: [], length: 0 };
  return {
    points,
    offsets: cumulative.map((d) => Math.round((d / length) * 1e6) / 1e6),
    length: round(length),
  };
}

/**
 * How far a token moves off its wire when another token comes the other way along it: half the
 * pill's height (20, as the player draws it) and a 1-unit gap, so the two pass side by side.
 */
export const PASSING_OFFSET = 11;

/**
 * Tokens of one step that travel the same stretch of wire in opposite directions would cover
 * each other (DR5-01, D-115). Each such token keeps to its right-hand side of its whole route,
 * like traffic, so the two pass side by side. Other tokens stay centred on their wires. The
 * runtime replays the points as given (ADR 004).
 */
export function keepApart(tokens: readonly Token[]): Token[] {
  const opposed = new Set<number>();
  for (let i = 0; i < tokens.length; i++) {
    for (let j = i + 1; j < tokens.length; j++) {
      if (meetHeadOn((tokens[i] as Token).points, (tokens[j] as Token).points)) {
        opposed.add(i);
        opposed.add(j);
      }
    }
  }
  return tokens.map((t, i) => {
    if (!opposed.has(i)) return t;
    const moved = keyframes(keepRight(t.points, PASSING_OFFSET));
    return { ...t, points: moved.points, offsets: moved.offsets, length: moved.length };
  });
}

/** Some segment of `a` and some segment of `b` lie on one line, overlap, and point opposite ways. */
function meetHeadOn(a: readonly Point[], b: readonly Point[]): boolean {
  for (let i = 1; i < a.length; i++) {
    for (let j = 1; j < b.length; j++) {
      if (opposite(a[i - 1] as Point, a[i] as Point, b[j - 1] as Point, b[j] as Point)) return true;
    }
  }
  return false;
}

function opposite(p: Point, q: Point, r: Point, s: Point): boolean {
  const d = { x: q.x - p.x, y: q.y - p.y };
  const e = { x: s.x - r.x, y: s.y - r.y };
  const len = Math.hypot(d.x, d.y);
  if (len === 0 || Math.hypot(e.x, e.y) === 0) return false;
  const cross = (u: Point, v: Point): number => u.x * v.y - u.y * v.x;
  const near = 0.5; // layout units
  // Same line: r and s are on the line through p and q.
  if (Math.abs(cross(d, { x: r.x - p.x, y: r.y - p.y })) / len > near) return false;
  if (Math.abs(cross(d, { x: s.x - p.x, y: s.y - p.y })) / len > near) return false;
  if (d.x * e.x + d.y * e.y >= 0) return false; // not opposite
  // Overlap: project r and s onto p→q and compare with [0, len].
  const along = (v: Point): number => ((v.x - p.x) * d.x + (v.y - p.y) * d.y) / len;
  const lo = Math.min(along(r), along(s));
  const hi = Math.max(along(r), along(s));
  return Math.min(hi, len) - Math.max(lo, 0) > near;
}

/** The polyline moved `by` units to its right (screen coordinates: y grows downwards). */
function keepRight(points: readonly Point[], by: number): Point[] {
  const normal = (a: Point, b: Point): Point => {
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: -(b.y - a.y) / len, y: (b.x - a.x) / len };
  };
  return points.map((p, i) => {
    const before = i > 0 ? normal(points[i - 1] as Point, p) : undefined;
    const after = i < points.length - 1 ? normal(p, points[i + 1] as Point) : undefined;
    const n1 = before ?? after ?? { x: 0, y: 0 };
    const n2 = after ?? before ?? { x: 0, y: 0 };
    // The mitre: parallel to both segments at a corner; n1 itself on a straight run or a U-turn.
    const k = 1 + n1.x * n2.x + n1.y * n2.y;
    const m = k < 1e-6 ? n1 : { x: (n1.x + n2.x) / k, y: (n1.y + n2.y) / k };
    return { x: p.x + m.x * by, y: p.y + m.y * by };
  });
}

/** b lies on the straight run from a to c, between them. */
function collinear(a: Point, b: Point, c: Point): boolean {
  const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
  const dot = (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y);
  return Math.abs(cross) < 1e-9 && dot > 0;
}
