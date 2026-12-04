/**
 * Bus template, placement (WBS 5.2.1, FR-52, ADR 003): sizes every element and places it. Bus
 * rails, taps and wires are routed around this by `bus.ts` (5.2.2); label wrapping is 5.2.3.
 *
 * - **Components** (elements without children) are at least 56 × 40, and as wide as their
 *   label plus padding. A top-level component is 72 high, so memory and I/O read as major parts.
 * - **Containers** lay out their children left to right in declaration order, in rows of at
 *   most six (more wrap onto the next row). Columns line up from row to row, so taps can run down
 *   the gutters between them. Within a row, children are bottom-aligned. A container has a label
 *   band at the top and padding on the other sides, and is at least as wide as its label.
 * - **The top level** is laid out the same way, with wider gaps.
 * - Two neighbours joined by a wire get a wider gap (24 px inside a container), so the wire's
 *   arrowhead has room (design review of the mock-ups, WBS 1.2.7).
 *
 * Coordinates are CSS pixels at 1:1 (diagrams never scale below it), from the top left of the
 * elements' bounding box. Same input, same output (NFR-09).
 *
 * Routing (5.2.2) needs room that depends on what it routes: lanes over and under each row,
 * gutters between columns, and edges long enough for their connection points. It says how much
 * through `Reservations`, and placement makes that room. `grids` gives routing the geometry.
 */
import type { DiagramGraph } from './graph.js';
import { fitLabel, type FittedLabel } from './labels.js';

export const PLACE = {
  /** Label size of components and containers (design-system.md §6). */
  labelSize: 13,
  labelPad: 12,
  minWidth: 56,
  height: 40,
  topHeight: 72,
  /** Container padding: label band at the top, then the sides and bottom. */
  padTop: 36,
  pad: 16,
  gap: 16,
  wireGap: 24,
  rowGap: 24,
  topGap: 40,
  topRowGap: 40,
  maxPerRow: 6,
  /** Label fitting (5.2.3, D-087): a component's text is at most this wide, on 2 lines (3 at the top level). */
  maxLabel: 136,
  lineHeight: 16,
  /** A container's one-line label may use the content's width, and at least this. */
  containerLabel: 240,
  /** Spacing of parallel lines: lanes, gutter lines and connection points on an edge. */
  lane: 8,
} as const;

/** Room routing needs. `owner` is a container's key, or `''` for the top level. */
export interface Reservations {
  /** Lanes over row `row` of `owner`'s grid, just above the row. */
  readonly above?: (owner: string, row: number) => number;
  /** Lanes under row `row`, just below it. */
  readonly below?: (owner: string, row: number) => number;
  /** Vertical lines in the gutter after column `col`. */
  readonly gutter?: (owner: string, col: number) => number;
  /** Connection points on the busier of the element's top and bottom edges. */
  readonly ports?: (key: string) => number;
}

export interface PlacedBox {
  readonly key: string;
  /** The full text: the accessible name, and the tooltip when cut short. */
  readonly label: string;
  /** The text as drawn (5.2.3). */
  readonly lines: readonly string[];
  readonly truncated: boolean;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly isContainer: boolean;
  readonly depth: number;
}

/** A grid of elements: a container's children, or the top level. */
export interface Grid {
  readonly owner: string;
  /** Keys of each row's elements, in order. */
  readonly rows: readonly (readonly string[])[];
  /** Per row: the top and bottom of its elements (they are bottom-aligned). */
  readonly rowTop: readonly number[];
  readonly rowBottom: readonly number[];
  /** Per column: its left and right edge. A gutter runs from one column's right to the next's left. */
  readonly colLeft: readonly number[];
  readonly colRight: readonly number[];
  /** The grid's extent, lanes included. */
  readonly top: number;
  readonly bottom: number;
}

export interface Placement {
  readonly width: number;
  readonly height: number;
  /** In declaration order. */
  readonly boxes: ReadonlyMap<string, PlacedBox>;
  /** By owner (`''` for the top level), for every grid with at least one element. */
  readonly grids: ReadonlyMap<string, Grid>;
}

interface Sized {
  readonly width: number;
  readonly height: number;
  /** Places this element (and its children) with its top left at (x, y). */
  readonly place: (x: number, y: number, out: Map<string, PlacedBox>, grids: Map<string, Grid>) => void;
}

const sum = (xs: readonly number[]): number => xs.reduce((s, x) => s + x, 0);
/** Room for `n` parallel lines, one lane apart and a lane clear of what is on either side. */
const room = (n: number): number => (n > 0 ? (n + 1) * PLACE.lane : 0);

export interface PlaceOptions {
  /** Measure labels for an unknown system face (`--system-fonts`, D-077). */
  readonly systemFonts?: boolean;
}

export function placeBus(
  graph: DiagramGraph,
  reserve: Reservations = {},
  { systemFonts = false }: PlaceOptions = {},
): Placement {
  const wired = new Set<string>();
  for (const l of graph.links) {
    if (l.kind === 'wire') wired.add(`${l.from}\n${l.to}`).add(`${l.to}\n${l.from}`);
  }
  const gapBetween = (a: string, b: string, base: number, wide: number): number =>
    wired.has(`${a}\n${b}`) ? Math.max(base, wide) : base;
  const above = (owner: string, r: number): number => room(reserve.above?.(owner, r) ?? 0);
  // Lanes under a row are the first thing in the gap below it, so they need no clearance above.
  const below = (owner: string, r: number): number => (reserve.below?.(owner, r) ?? 0) * PLACE.lane;
  const gutter = (owner: string, c: number): number => room(reserve.gutter?.(owner, c) ?? 0);

  /** Lays `keys` out in aligned rows; returns the block's size and how to place it. */
  const grid = (owner: string, keys: readonly string[], gap: number, wide: number, rowGap: number): Sized => {
    const items = keys.map((k) => ({ key: k, sized: size(k) }));
    const rows: (typeof items)[] = [];
    for (let i = 0; i < items.length; i += PLACE.maxPerRow) rows.push(items.slice(i, i + PLACE.maxPerRow));
    const columns = Math.min(PLACE.maxPerRow, items.length);
    const colWidth = Array.from({ length: columns }, (_, c) =>
      Math.max(0, ...rows.map((r) => r[c]?.sized.width ?? 0)),
    );
    // The gap after each column: the widest any row needs there, and room for its gutter lines.
    const colGap = Array.from({ length: Math.max(0, columns - 1) }, (_, c) =>
      Math.max(
        gap,
        gutter(owner, c),
        ...rows.map((r) => {
          const a = r[c];
          const b = r[c + 1];
          return a && b ? gapBetween(a.key, b.key, gap, wide) : gap;
        }),
      ),
    );
    const rowHeight = rows.map((r) => Math.max(...r.map((i) => i.sized.height)));
    const over = rows.map((_, r) => above(owner, r));
    const under = rows.map((_, r) => below(owner, r));
    const width = sum(colWidth) + sum(colGap);
    const height = sum(rowHeight) + Math.max(0, rows.length - 1) * rowGap + sum(over) + sum(under);
    return {
      width,
      height,
      place: (x0, y0, out, grids) => {
        const colLeft: number[] = [];
        const colRight: number[] = [];
        let x = x0;
        colWidth.forEach((w, c) => {
          colLeft.push(x);
          colRight.push(x + w);
          x += w + (colGap[c] ?? 0);
        });
        const rowTop: number[] = [];
        const rowBottom: number[] = [];
        let y = y0;
        rows.forEach((row, r) => {
          y += over[r] as number;
          const h = rowHeight[r] as number;
          rowTop.push(y);
          rowBottom.push(y + h);
          row.forEach((item, c) =>
            item.sized.place(colLeft[c] as number, y + h - item.sized.height, out, grids),
          );
          y += h + (under[r] as number) + rowGap;
        });
        if (rows.length > 0) {
          grids.set(owner, {
            owner,
            rows: rows.map((r) => r.map((i) => i.key)),
            rowTop,
            rowBottom,
            colLeft,
            colRight,
            top: y0,
            bottom: y0 + height,
          });
        }
      },
    };
  };

  const size = (key: string): Sized => {
    const node = graph.nodes.get(key);
    if (!node) return { width: 0, height: 0, place: () => undefined };
    const ports = room(reserve.ports?.(key) ?? 0);
    const box = (x: number, y: number, width: number, height: number, fit: FittedLabel): PlacedBox => ({
      key,
      label: node.label,
      lines: fit.lines,
      truncated: fit.truncated,
      x,
      y,
      width,
      height,
      isContainer: node.isContainer,
      depth: node.depth,
    });
    if (!node.isContainer) {
      const top = node.depth === 0;
      const fit = fitLabel(node.label, PLACE.maxLabel, top ? 3 : 2, {
        size: PLACE.labelSize,
        weight: 400,
        systemFonts,
      });
      const width = Math.max(PLACE.minWidth, Math.ceil(fit.width) + 2 * PLACE.labelPad, ports);
      const height = Math.max(
        top ? PLACE.topHeight : PLACE.height,
        fit.lines.length * PLACE.lineHeight + 2 * PLACE.labelPad,
      );
      return { width, height, place: (x, y, out) => void out.set(key, box(x, y, width, height, fit)) };
    }
    const inner = grid(key, node.children, PLACE.gap, PLACE.wireGap, PLACE.rowGap);
    // A container's label has one line in its band, as wide as the content or a minimum.
    const room600 = Math.max(PLACE.containerLabel, inner.width + 2 * PLACE.pad - 2 * PLACE.labelPad);
    const fit = fitLabel(node.label, room600, 1, { size: PLACE.labelSize, weight: 600, systemFonts });
    const width = Math.max(inner.width + 2 * PLACE.pad, Math.ceil(fit.width) + 2 * PLACE.labelPad, ports);
    const height = PLACE.padTop + inner.height + PLACE.pad;
    return {
      width,
      height,
      place: (x, y, out, grids) => {
        // The container first, so boxes stay in declaration order.
        out.set(key, box(x, y, width, height, fit));
        inner.place(x + PLACE.pad, y + PLACE.padTop, out, grids);
      },
    };
  };

  const top = grid('', graph.roots, PLACE.topGap, PLACE.topGap, PLACE.topRowGap);
  const placed = new Map<string, PlacedBox>();
  const grids = new Map<string, Grid>();
  top.place(0, 0, placed, grids);
  // Declaration order, whatever order the walk placed them in.
  const boxes = new Map<string, PlacedBox>();
  for (const key of graph.nodes.keys()) {
    const b = placed.get(key);
    if (b) boxes.set(key, b);
  }
  return { width: top.width, height: top.height, boxes, grids };
}
