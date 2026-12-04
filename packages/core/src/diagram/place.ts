/**
 * Bus template, placement (WBS 5.2.1, FR-52, ADR 003): sizes every element and places it. Bus
 * rails, taps and wires are drawn around this by 5.2.2; label wrapping is 5.2.3.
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
 */
import type { DiagramGraph } from './graph.js';
import { textWidth } from './measure.js';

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
} as const;

export interface PlacedBox {
  readonly key: string;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly isContainer: boolean;
  readonly depth: number;
}

export interface Placement {
  readonly width: number;
  readonly height: number;
  /** In declaration order. */
  readonly boxes: ReadonlyMap<string, PlacedBox>;
}

interface Sized {
  readonly width: number;
  readonly height: number;
  /** Places this element (and its children) with its top left at (x, y). */
  readonly place: (x: number, y: number, out: Map<string, PlacedBox>) => void;
}

export function placeBus(graph: DiagramGraph): Placement {
  const wired = new Set<string>();
  for (const l of graph.links) {
    if (l.kind === 'wire') wired.add(`${l.from}\n${l.to}`).add(`${l.to}\n${l.from}`);
  }
  const gapBetween = (a: string, b: string, base: number, wide: number): number =>
    wired.has(`${a}\n${b}`) ? Math.max(base, wide) : base;

  /** Lays `keys` out in aligned rows; returns the block's size and how to place it. */
  const grid = (keys: readonly string[], gap: number, wide: number, rowGap: number): Sized => {
    const items = keys.map((k) => ({ key: k, sized: size(k) }));
    const rows: (typeof items)[] = [];
    for (let i = 0; i < items.length; i += PLACE.maxPerRow) rows.push(items.slice(i, i + PLACE.maxPerRow));
    const columns = Math.min(PLACE.maxPerRow, items.length);
    const colWidth = Array.from({ length: columns }, (_, c) =>
      Math.max(0, ...rows.map((r) => r[c]?.sized.width ?? 0)),
    );
    // The gap after each column: the widest any row needs there.
    const colGap = Array.from({ length: Math.max(0, columns - 1) }, (_, c) =>
      Math.max(
        gap,
        ...rows.map((r) => {
          const a = r[c];
          const b = r[c + 1];
          return a && b ? gapBetween(a.key, b.key, gap, wide) : gap;
        }),
      ),
    );
    const rowHeight = rows.map((r) => Math.max(...r.map((i) => i.sized.height)));
    const width = colWidth.reduce((s, w) => s + w, 0) + colGap.reduce((s, g) => s + g, 0);
    const height = rowHeight.reduce((s, h) => s + h, 0) + Math.max(0, rows.length - 1) * rowGap;
    return {
      width,
      height,
      place: (x0, y0, out) => {
        let y = y0;
        rows.forEach((row, r) => {
          let x = x0;
          row.forEach((item, c) => {
            const h = rowHeight[r] as number;
            item.sized.place(x, y + h - item.sized.height, out);
            x += (colWidth[c] as number) + (colGap[c] ?? 0);
          });
          y += (rowHeight[r] as number) + rowGap;
        });
      },
    };
  };

  const size = (key: string): Sized => {
    const node = graph.nodes.get(key);
    if (!node) return { width: 0, height: 0, place: () => undefined };
    const labelWidth = (weight: 400 | 600): number =>
      Math.ceil(textWidth(node.label, PLACE.labelSize, weight)) + 2 * PLACE.labelPad;
    const box = (x: number, y: number, width: number, height: number): PlacedBox => ({
      key,
      label: node.label,
      x,
      y,
      width,
      height,
      isContainer: node.isContainer,
      depth: node.depth,
    });
    if (!node.isContainer) {
      const width = Math.max(PLACE.minWidth, labelWidth(400));
      const height = node.depth === 0 ? PLACE.topHeight : PLACE.height;
      return { width, height, place: (x, y, out) => void out.set(key, box(x, y, width, height)) };
    }
    const inner = grid(node.children, PLACE.gap, PLACE.wireGap, PLACE.rowGap);
    const width = Math.max(inner.width + 2 * PLACE.pad, labelWidth(600));
    const height = PLACE.padTop + inner.height + PLACE.pad;
    return {
      width,
      height,
      place: (x, y, out) => {
        // The container first, so boxes stay in declaration order.
        out.set(key, box(x, y, width, height));
        inner.place(x + PLACE.pad, y + PLACE.padTop, out);
      },
    };
  };

  const top = grid(graph.roots, PLACE.topGap, PLACE.topGap, PLACE.topRowGap);
  const placed = new Map<string, PlacedBox>();
  top.place(0, 0, placed);
  // Declaration order, whatever order the walk placed them in.
  const boxes = new Map<string, PlacedBox>();
  for (const key of graph.nodes.keys()) {
    const b = placed.get(key);
    if (b) boxes.set(key, b);
  }
  return { width: top.width, height: top.height, boxes };
}
