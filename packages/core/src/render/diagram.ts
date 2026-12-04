/**
 * Diagram SVG (WBS 5.3.1, FR-52, FR-56, ADR 002, D-088): draws a `DiagramLayout` as inline SVG in
 * its start state, so the diagram is there without JavaScript and in print.
 *
 * - Containers first (outer before inner), then components, then lines, so lines cross the
 *   outlines of the containers they leave. Each line is drawn over a halo in the background
 *   colour, so a crossing reads as a crossing; only junctions get dots (ADR 003).
 * - Bus labels, then value badges last, so nothing covers a value.
 * - Badges show the start values of the first animation bound to the diagram; an element without
 *   a value has none (D-026).
 * - Only classes and geometry attributes: no inline styles, no scripts (CSP, D-041). Every piece of
 *   author text is escaped. Ids are made from the diagram's own internal id, so two diagrams on
 *   one page never share a marker.
 */
import type { DiagramLayout, ElementBox, Point, Segment } from '../ast.js';
import { MONO_ADVANCE, UNITS_PER_EM } from '../diagram/font-metrics.js';
import { attr, text } from './html.js';

export const BADGE = {
  size: 12,
  height: 17,
  /** Text padding inside the pill. */
  pad: 5,
  minWidth: 18,
  /** The pill overhangs the element's top-right corner by this much. */
  overhang: 6,
} as const;

const LINE_HEIGHT = 16;

/** Coordinates to at most two decimals, so output is stable and small. */
const n = (v: number): string => String(Math.round(v * 100) / 100);
const d = (points: readonly Point[]): string =>
  points.map((p, i) => `${i === 0 ? 'M' : 'L'}${n(p.x)} ${n(p.y)}`).join('');

/**
 * `value` as drawn in a badge on an element `width` wide: cut with "…" so the badge is no wider
 * than the element (A4-02). The full value is the badge's `<title>`.
 */
export function badgeText(value: string, width: number): string {
  const chars = [...value];
  const fits = Math.max(
    1,
    Math.floor(((width - 2 * BADGE.pad) * UNITS_PER_EM) / (MONO_ADVANCE * BADGE.size)),
  );
  return chars.length <= fits ? value : `${chars.slice(0, Math.max(1, fits - 1)).join('')}…`;
}

export function badgeWidth(value: string): number {
  const chars = [...value].length;
  return Math.max(
    BADGE.minWidth,
    Math.ceil((chars * MONO_ADVANCE * BADGE.size) / UNITS_PER_EM) + 2 * BADGE.pad,
  );
}

interface DiagramSvgOptions {
  /** The diagram's internal id: prefix for marker ids. */
  readonly id: string;
  /**
   * The diagram's name (its caption's text). Given as `aria-label`, not `aria-labelledby`: an SVG
   * image named by reference crashes Firefox's content process when an accessibility checker
   * runs after the name is computed (reproduced on a minimal page; D-088).
   */
  readonly label: string;
  /** Id of the text alternative, if any. */
  readonly describedBy?: string;
  /** Start values by element key. */
  readonly values: ReadonlyMap<string, string>;
}

export function renderDiagramSvg(layout: DiagramLayout, o: DiagramSvgOptions): string {
  const arrow = `${o.id}-arrow`;
  const arrowBus = `${o.id}-arrow-bus`;
  const describedBy = o.describedBy !== undefined ? ` aria-describedby="${attr(o.describedBy)}"` : '';
  let s =
    `<svg class="dl-diagram-svg" viewBox="0 0 ${n(layout.width)} ${n(layout.height)}" width="${n(layout.width)}" height="${n(layout.height)}"` +
    ` role="img" aria-label="${attr(o.label)}"${describedBy} focusable="false">` +
    '<defs>' +
    marker(arrow, 'dl-arrowhead') +
    marker(arrowBus, 'dl-arrowhead-bus') +
    '</defs>' +
    `<rect class="dl-diagram-bg" width="${n(layout.width)}" height="${n(layout.height)}"/>`;

  const boxes = Object.entries(layout.elements);
  // Containers outer first: a container always encloses its children, so larger area first.
  const containers = boxes
    .filter(([, e]) => e.isContainer)
    .sort(([, a], [, b]) => b.width * b.height - a.width * a.height);
  for (const [key, e] of containers) s += container(key, e);
  for (const [key, e] of boxes) if (!e.isContainer) s += component(key, e);

  for (const seg of layout.segments) s += line(seg, seg.kind === 'wire' ? arrow : arrowBus);
  for (const j of layout.junctions) {
    s += `<circle class="dl-junction" cx="${n(j.x)}" cy="${n(j.y)}" r="3.5"/>`;
  }
  for (const l of layout.labels) {
    const title = l.truncated ? `<title>${text(l.label)}</title>` : '';
    s +=
      `<text class="dl-bus-label" data-bus="${attr(l.bus)}" x="${n(l.x + l.width)}" y="${n(l.y + l.height / 2)}">` +
      `${title}${text(l.text)}</text>`;
  }
  for (const [key, e] of boxes) {
    const value = o.values.get(key);
    if (value !== undefined && value !== '') s += badge(key, e, value);
  }
  return `${s}</svg>`;
}

function marker(id: string, cls: string): string {
  return (
    `<marker id="${attr(id)}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8"` +
    ` markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path class="${cls}" d="M0 0L10 5L0 10z"/></marker>`
  );
}

function container(key: string, e: ElementBox): string {
  const title = e.truncated ? `<title>${text(e.label)}</title>` : '';
  return (
    `<g class="dl-container" data-element="${attr(key)}">${title}` +
    `<rect x="${n(e.x)}" y="${n(e.y)}" width="${n(e.width)}" height="${n(e.height)}" rx="14"/>` +
    `<text x="${n(e.x + 12)}" y="${n(e.y + 18)}">${text(e.lines[0] ?? '')}</text></g>`
  );
}

function component(key: string, e: ElementBox): string {
  const title = e.truncated ? `<title>${text(e.label)}</title>` : '';
  const cx = e.x + e.width / 2;
  const cy = e.y + e.height / 2;
  const lines = e.lines
    .map(
      (l, i) =>
        `<tspan x="${n(cx)}" y="${n(cy + (i - (e.lines.length - 1) / 2) * LINE_HEIGHT)}">${text(l)}</tspan>`,
    )
    .join('');
  return (
    `<g class="dl-element" data-element="${attr(key)}">${title}` +
    `<rect x="${n(e.x)}" y="${n(e.y)}" width="${n(e.width)}" height="${n(e.height)}" rx="8"/>` +
    `<text>${lines}</text></g>`
  );
}

function line(seg: Segment, arrowId: string): string {
  const cls = seg.kind === 'wire' ? 'dl-wire' : seg.kind === 'bus-rail' ? 'dl-bus-rail' : 'dl-bus-tap';
  const start = seg.arrowStart ? ` marker-start="url(#${attr(arrowId)})"` : '';
  const end = seg.arrowEnd ? ` marker-end="url(#${attr(arrowId)})"` : '';
  const path = d(seg.points);
  return (
    `<path class="dl-halo" d="${path}"/>` +
    `<path class="${cls}" data-segment="${attr(seg.id)}" d="${path}"${start}${end}/>`
  );
}

function badge(key: string, e: ElementBox, value: string): string {
  const shown = badgeText(value, e.width);
  const w = badgeWidth(shown);
  const right = e.x + e.width + BADGE.overhang;
  const title = shown === value ? '' : `<title>${text(value)}</title>`;
  return (
    `<g class="dl-badge" data-badge="${attr(key)}">${title}` +
    `<rect x="${n(right - w)}" y="${n(e.y - BADGE.height / 2)}" width="${n(w)}" height="${BADGE.height}" rx="4"/>` +
    `<text x="${n(right - w / 2)}" y="${n(e.y)}">${text(shown)}</text></g>`
  );
}
