/**
 * A drawable line from its raw points (WBS 5.2.2), shared by the diagram templates.
 */
import type { Point, Segment } from '../ast.js';

/** A segment with its corners only (repeated and straight-through points removed). */
export function segment(
  id: string,
  kind: Segment['kind'],
  link: string,
  raw: readonly Point[],
  arrowStart: boolean,
  arrowEnd: boolean,
): Segment {
  const pts: Point[] = [];
  for (const p of raw) {
    const last = pts.at(-1);
    if (last && last.x === p.x && last.y === p.y) continue;
    const prev = pts.at(-2);
    if (prev && last && ((prev.x === last.x && last.x === p.x) || (prev.y === last.y && last.y === p.y)))
      pts.pop();
    pts.push(p);
  }
  let length = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1] as Point;
    const b = pts[i] as Point;
    length += Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  }
  return {
    id,
    kind,
    link,
    points: pts,
    length,
    ...(arrowStart ? { arrowStart: true } : {}),
    ...(arrowEnd ? { arrowEnd: true } : {}),
  };
}
