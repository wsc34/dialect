/**
 * Static HTML for Dialect blocks (WBS 2.5.1, ADR 002). This is the no-JS and print form; the
 * runtime (M2 trees and cards, M4–M5 diagrams and animations) upgrades it in place. Prose comes from the host (compile.ts).
 *
 * Titles render as escaped plain text for now; styled titles (emphasis, code) come with the tree
 * and card components (WBS 3.2.x, 3.3.x).
 *
 * The static markup creates no landmarks (D-057): a document may hold many trees and pages, and
 * landmarks for each would clutter screen-reader navigation (and repeat names when several notes
 * share a page). Structure comes from headings and lists; the runtime adds `role="tree"` and
 * dialog semantics when it upgrades the markup (M2). Animations are a `div` with a visible name,
 * not a named `section` (which would be a region landmark).
 */
import type {
  AnimationBlock,
  DiagramBlock,
  ElementDecl,
  LinkResult,
  PageBlock,
  PageLink,
  SourceFallbackBlock,
  StateSnapshot,
  StepItem,
  TreeBlock,
  TreeNode,
} from '../ast.js';
import { serialiseTimeline } from '../animation/timeline.js';
import { layoutOf } from '../diagram/layout.js';
import { buildGraph } from '../diagram/graph.js';
import { displayText } from '../values.js';
import { renderDiagramSvg } from './diagram.js';
import { attr, ident, text, type Ids } from './html.js';

export interface RenderContext {
  readonly links: LinkResult;
  readonly pages: ReadonlyMap<string, PageLink>;
  /** Animation names default to "Animation n" in document order (grammar-animation §2.7). */
  readonly animationNumbers: ReadonlyMap<string, number>;
  readonly ids: Ids;
  /**
   * Source lines that a diagram or animation could not use (FR-18), by block id. They are shown
   * as written, so readers never silently lose content (diagnostics are hidden in production).
   */
  readonly notUnderstood: ReadonlyMap<string, readonly string[]>;
  /**
   * Start values per diagram block id, from the first animation bound to it: the static
   * diagram shows them as badges (FR-56, D-026).
   */
  readonly diagramStart: ReadonlyMap<string, ReadonlyMap<string, string>>;
}

function notUnderstood(ctx: RenderContext, id: string): string {
  const lines = ctx.notUnderstood.get(id);
  if (!lines?.length) return '';
  return (
    `<div class="dl-not-understood"><p>Not understood (shown as written):</p><ul>` +
    lines.map((l) => `<li><code>${text(l)}</code></li>`).join('') +
    `</ul></div>`
  );
}

/** The "opens a card" icon (design system §6): with the colour and underline, never colour alone. */
const CARD_ICON =
  '<svg class="dl-icon dl-card-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
  '<path d="M4 6h11v12H4zM17 8h3v12H9v-2h11z" fill-rule="evenodd"/></svg>';

/** The card icon after a word joiner, hidden from assistive technology as a whole. */
const ICON_AFTER = `<span class="dl-icon-after" aria-hidden="true">&#8288;${CARD_ICON}</span>`;

/**
 * Tree (WBS 3.2.1, FR-21, FR-93): a fully expanded nested list. A node is a link only when a page
 * with its title exists; without JavaScript it is an in-page anchor to that page, and the runtime
 * turns it into a button that opens the page as a card.
 */
export function renderTree(tree: TreeBlock, ctx: RenderContext): string {
  const node = (n: TreeNode): string => {
    const slug = ctx.links.nodeTargets[n.id];
    const cls = n.depth === 0 ? 'dl-node dl-root' : 'dl-node';
    // The card icon is inside the label, after a word joiner, so it always follows the last
    // word, even when the label wraps or is shorter than its minimum width (design review,
    // WBS 4.4.1).
    const head = slug
      ? `<a class="${cls} dl-link" href="#${ctx.ids.slug(slug)}"><span class="dl-label">${text(n.title.text)}${ICON_AFTER}</span></a>`
      : `<span class="${cls}"><span class="dl-label">${text(n.title.text)}</span></span>`;
    const children = n.children.length ? `<ul>${n.children.map(node).join('')}</ul>` : '';
    return `<li id="${ctx.ids.internal(n.id)}">${head}${children}</li>`;
  };
  const open = tree.open === 'all' ? 'all' : String(tree.open);
  return (
    `<dl-tree id="${ctx.ids.internal(tree.id)}" data-layout="${tree.layout}" data-open="${open}">` +
    `<div class="dl-tree"><ul>${node(tree.root)}</ul></div>` +
    `</dl-tree>\n`
  );
}

/** Opening HTML of a page; the body follows, then `pageClose`. */
export function pageOpen(page: PageBlock, depth: number, ctx: RenderContext): string {
  const link = ctx.pages.get(page.id);
  const level = Math.min(6, 2 + depth);
  const title = page.title ? text(page.title.text) : 'Untitled page';
  if (!link) {
    return `<section class="dl-page dl-untitled"><h${level}>${title}</h${level}>\n`;
  }
  const slug = ctx.ids.slug(link.slug);
  switch (link.presentation) {
    case 'card':
      return (
        `<dl-page id="${slug}"><section class="dl-page">` +
        `<h${level} id="${slug}-title">${title}</h${level}>\n`
      );
    case 'orphan':
      return `<details class="dl-page dl-orphan" id="${slug}"><summary>${title}</summary>\n`;
    case 'duplicate':
      return `<section class="dl-page dl-duplicate" id="${slug}"><h${level}>${title}</h${level}>\n`;
  }
}

export function pageClose(page: PageBlock, ctx: RenderContext): string {
  const link = ctx.pages.get(page.id);
  if (link?.presentation === 'card') return '</section></dl-page>\n';
  if (link?.presentation === 'orphan') return '</details>\n';
  return '</section>\n';
}

export function renderDiagram(d: DiagramBlock, ctx: RenderContext): string {
  const top = d.elements.filter((e) => e.parent === undefined);
  const name = d.title ?? `Diagram of ${list(top.map((e) => e.name.text))}`;
  const children = new Map<string, ElementDecl[]>();
  for (const e of d.elements) {
    if (e.parent === undefined) continue;
    children.set(e.parent, [...(children.get(e.parent) ?? []), e]);
  }
  // The text alternative (WBS 5.3.2, FR-55): elements with their containment and current values,
  // then connections in words, since an arrow character is read out as "right arrow".
  const values = ctx.diagramStart.get(d.id) ?? new Map<string, string>();
  const element = (e: ElementDecl): string => {
    const inner = children.get(e.name.key);
    const value = values.get(e.name.key);
    const shown =
      value !== undefined && value !== ''
        ? `, value <span class="dl-value" data-element="${attr(e.name.key)}">${text(value)}</span>`
        : '';
    return `<li>${text(e.name.text)}${shown}${inner ? `<ul>${inner.map(element).join('')}</ul>` : ''}</li>`;
  };
  const words = (what: string, from: string, to: string, direction: string): string =>
    direction === '<->'
      ? `${what} between ${text(from)} and ${text(to)}`
      : `${what} from ${text(from)} to ${text(to)}`;
  const connections = [
    ...d.wires.map((w) => words('wire', w.from.text, w.to.text, w.direction)),
    ...d.buses.flatMap((b) =>
      b.links.map((l) => words(`${text(b.label.text)} bus`, l.from.text, l.to.text, l.direction)),
    ),
  ];
  const dataId = d.diagramId !== undefined ? ` data-diagram-id="${ident(d.diagramId)}"` : '';
  const id = ctx.ids.internal(d.id);
  const lists =
    (top.length
      ? `<p class="dl-diagram-heading">Elements</p><ul class="dl-elements">${top.map(element).join('')}</ul>`
      : '') +
    (connections.length
      ? `<p class="dl-diagram-heading">Connections</p><ul class="dl-connections">${connections.map((c) => `<li>${c}</li>`).join('')}</ul>`
      : '');
  // A drawn diagram's lists become its text alternative (5.3.2). A diagram that cannot be drawn
  // (none of its elements, or containers in a flow, D-091) keeps them visible.
  const svg = top.length > 0 ? drawn(d, id, name, ctx) : undefined;
  const body =
    svg === undefined
      ? lists
      : `<div class="dl-diagram-scroll" role="group" tabindex="0" aria-labelledby="${id}-name">${svg}</div>` +
        // Read only as the image's description (a referenced node is read even when hidden), so
        // browse mode does not read it a second time.
        `<p class="dl-diagram-text" id="${id}-text" aria-hidden="true">${describe(
          d,
          children,
          values,
          connections,
          Object.values(ctx.links.timelines).some((t) => t.diagramId === d.id),
        )}</p>`;
  return (
    `<dl-diagram id="${id}"${dataId} data-layout="${d.layout}">` +
    `<figure class="dl-figure${svg === undefined ? '' : ' dl-figure-drawn'}"><figcaption id="${id}-name">${text(name)}</figcaption>` +
    body +
    notUnderstood(ctx, d.id) +
    `</figure></dl-diagram>\n`
  );
}

/**
 * The diagram's description in sentences (WBS 5.3.2, FR-55): "Elements: CPU, containing CU,
 * PC (value 0) and MAR; Main Memory. Connections: wire from PC to MAR; …." Containment nests in
 * brackets below the top level. Values are in `.dl-value-of` slots, which the player updates.
 */
function describe(
  d: DiagramBlock,
  children: ReadonlyMap<string, readonly ElementDecl[]>,
  values: ReadonlyMap<string, string>,
  connections: readonly string[],
  animated: boolean,
): string {
  // In an animated diagram each name is marked, so the player can put a value after it
  // (WBS 6.2.1). Nothing empty is emitted: a description reads hidden text too.
  const one = (e: ElementDecl, nested: boolean): string => {
    const value = values.get(e.name.key);
    const key = attr(e.name.key);
    const name = animated
      ? `<span class="dl-name" data-element="${key}">${text(e.name.text)}</span>`
      : text(e.name.text);
    const shown =
      value !== undefined && value !== ''
        ? `<span class="dl-value-of" data-element="${key}"> (value <span class="dl-value">${text(value)}</span>)</span>`
        : '';
    const inner = children.get(e.name.key);
    if (!inner?.length) return `${name}${shown}`;
    const contents = `containing ${list(inner.map((c) => one(c, true)))}`;
    return nested ? `${name}${shown} (${contents})` : `${name}${shown}, ${contents}`;
  };
  const top = d.elements.filter((e) => e.parent === undefined);
  const elements = `Elements: ${top.map((e) => one(e, false)).join('; ')}.`;
  return connections.length ? `${elements} Connections: ${connections.join('; ')}.` : elements;
}

/** The diagram's SVG, or undefined if it cannot be laid out (the lists are shown instead). */
function drawn(d: DiagramBlock, id: string, name: string, ctx: RenderContext): string | undefined {
  try {
    const layout = layoutOf(buildGraph(d));
    if (!layout) return undefined;
    return renderDiagramSvg(layout, {
      id,
      label: name,
      describedBy: `${id}-text`,
      values: ctx.diagramStart.get(d.id) ?? new Map(),
    });
  } catch {
    return undefined;
  }
}

export function renderAnimation(a: AnimationBlock, diagramId: string, ctx: RenderContext): string {
  const name = a.name ?? `Animation ${ctx.animationNumbers.get(a.id) ?? 1}`;
  // The precomputed timeline (FR-71), escaped as an attribute: no script element is emitted.
  const timeline = ctx.links.timelines[a.id];
  // The start state as the animation uses it: values for elements it does not know are dropped
  // (DL0503), as the player drops them (A5-07).
  const given = timeline
    ? changes({}, timeline.start, names(a))
    : a.start.map((s) => `${text(s.target.text)} = ${text(displayText(s.value))}`).join(', ');
  const start = given ? `<p class="dl-start">Start: ${given}.</p>` : '';
  const steps = a.steps
    .map((s, n) => {
      const caption = s.items.find((i) => i.kind === 'caption');
      const run = timeline?.steps[n];
      if (!run) {
        const body = caption
          ? text(caption.text)
          : s.items.length
            ? s.items.map(itemText).join('; ')
            : 'pause';
        return `<li>${body}</li>`;
      }
      // For print and without JavaScript (WBS 6.3.1, FR-92, FR-93, A1-21): what moves, with its
      // value, then the state the step leaves.
      const before = n === 0 ? timeline.start : (timeline.steps[n - 1]?.after ?? {});
      const what = caption ? `${text(caption.text)} (${text(run.summary)})` : text(run.summary);
      const after = changes(before, run.after, names(a));
      return `<li>${what}${after ? `. <span class="dl-step-after">After: ${after}.</span>` : ''}</li>`;
    })
    .join('');
  // Across a page's edge it cannot play (DL0513): no binding, so the runtime leaves the list.
  const bind = timeline?.playable !== false;
  const data = timeline && bind ? ` data-timeline="${attr(serialiseTimeline(timeline))}"` : '';
  const target = bind ? ` data-for="${ctx.ids.internal(diagramId)}"` : '';
  return (
    `<dl-animation id="${ctx.ids.internal(a.id)}"${target} data-duration="${a.durationMs}" data-hold="${a.holdMs}"${data}>` +
    `<div class="dl-animation"><p class="dl-animation-name">${text(name)}</p>${start}<ol class="dl-steps">${steps}</ol>${notUnderstood(ctx, a.id)}</div>` +
    `</dl-animation>\n`
  );
}

/** Element display names by key, from the names the animation itself uses. */
function names(a: AnimationBlock): Map<string, string> {
  const m = new Map<string, string>();
  const add = (n: { key: string; text: string }): void => {
    if (!m.has(n.key)) m.set(n.key, n.text);
  };
  for (const s of a.start) add(s.target);
  for (const step of a.steps) {
    for (const i of step.items) {
      if (i.kind === 'transfer' || i.kind === 'signal') {
        add(i.from);
        add(i.to);
      } else if (i.kind === 'set') add(i.assignment.target);
      else if (i.kind === 'clear' || i.kind === 'highlight') add(i.target);
    }
  }
  return m;
}

/** The values a step changed, in words: "MAR = 0, Temp empty"; empty if nothing changed. */
function changes(before: StateSnapshot, after: StateSnapshot, names: ReadonlyMap<string, string>): string {
  const own = (o: StateSnapshot, k: string): string | undefined =>
    Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined;
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  return keys
    .filter((k) => own(before, k) !== own(after, k))
    .map((k) => {
      const v = own(after, k);
      const name = text(names.get(k) ?? k);
      return v === undefined || v === '' ? `${name} empty` : `${name} = ${text(v)}`;
    })
    .join(', ');
}

/** A block shown as its source text (FR-18). */
export function renderSource(source: string, language: string, ids: Ids, id?: string): string {
  const idAttr = id !== undefined ? ` id="${ids.internal(id)}"` : '';
  return `<pre class="dl-source"${idAttr} data-language="${attr(language)}"><code>${text(source)}</code></pre>\n`;
}

export function renderFallback(b: SourceFallbackBlock, ids: Ids): string {
  return renderSource(b.source, b.language, ids, b.id);
}

function itemText(i: StepItem): string {
  switch (i.kind) {
    case 'transfer':
    case 'signal': {
      const what = i.what ? `${text(displayText(i.what))}: ` : '';
      const via = i.via.length ? ` via ${i.via.map((v) => text(v.text)).join(', ')}` : '';
      const kind = i.kind === 'signal' ? ' (signal)' : '';
      return `${what}${text(i.from.text)} → ${text(i.to.text)}${via}${kind}`;
    }
    case 'set':
      return `${text(i.assignment.target.text)} set to ${text(displayText(i.assignment.value))}`;
    case 'clear':
      return `${text(i.target.text)} cleared`;
    case 'highlight':
      return `${text(i.target.text)} highlighted`;
    case 'caption':
      return text(i.text);
  }
}

/** "A", "A and B", "A, B and C". */
function list(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? 'nothing';
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1) as string}`;
}
