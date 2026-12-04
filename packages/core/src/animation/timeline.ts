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
      const tokens: Token[] = result.tokens.map((t) => {
        const route = routes.get(items[t.item] as Transfer | Signal)?.route;
        const { points, offsets, length } = keyframes(route?.points ?? []);
        return { kind: t.kind, label: t.label, from: t.from, to: t.to, points, offsets, length };
      });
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

/** b lies on the straight run from a to c, between them. */
function collinear(a: Point, b: Point, c: Point): boolean {
  const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
  const dot = (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y);
  return Math.abs(cross) < 1e-9 && dot > 0;
}
