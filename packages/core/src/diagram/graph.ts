/**
 * Diagram graph model (WBS 5.1.1, FR-50, ADR 003). The structure that layout (5.2.x) and
 * routing (6.1.2) share, built from a parsed, already validated `DiagramBlock`:
 *
 * - **nodes**: every element, keyed by name key, with its containment (parent, children in
 *   declaration order, depth) and whether it is drawn as a container;
 * - **links**: every connection as declared, wires first, then buses in rail order;
 * - **arcs**: the directed adjacency routing follows. `A <-> B` gives an arc each way, `A -> B`
 *   one (D-025);
 * - **buses**: in rail order, with their taps (the distinct elements they link, in order of
 *   first appearance).
 *
 * The parser has already reported and dropped bad input (unknown names, self-connections,
 * repeated wires, containment errors), so building the graph cannot fail. Everything is in a
 * fixed order, so layout stays deterministic (NFR-09).
 */
import type { DiagramBlock, LayoutName, NodeId } from '../ast.js';

export interface GraphNode {
  readonly key: string;
  /** Display text: the spelling at the first declaration. */
  readonly label: string;
  /** Position in the diagram's declaration order. */
  readonly index: number;
  readonly parent: string | undefined;
  /** Name keys of the direct children, in declaration order. */
  readonly children: readonly string[];
  /** 0 for a top-level element. */
  readonly depth: number;
  /** An element with children is drawn as a container region (grammar §2.1). */
  readonly isContainer: boolean;
}

export interface GraphLink {
  /** `w<n>` for the n-th wire, `b<rail>.<n>` for the n-th link of a bus. */
  readonly id: string;
  readonly kind: 'wire' | 'bus';
  /** The bus's name key, for a bus link. */
  readonly bus?: string;
  readonly from: string;
  readonly to: string;
  readonly bidirectional: boolean;
}

/** One direction of travel along a link. */
export interface Arc {
  readonly link: string;
  readonly from: string;
  readonly to: string;
}

export interface GraphBus {
  readonly key: string;
  readonly label: string;
  /** 0 for the first rail (the bus whose label appeared first). */
  readonly rail: number;
  /** Ids of this bus's links, in declaration order. */
  readonly links: readonly string[];
  /** The distinct elements this bus links, in order of first appearance. */
  readonly taps: readonly string[];
}

export interface DiagramGraph {
  readonly diagramId: NodeId;
  readonly layout: LayoutName;
  /** In declaration order. */
  readonly nodes: ReadonlyMap<string, GraphNode>;
  /** Top-level elements, in declaration order. */
  readonly roots: readonly string[];
  readonly links: readonly GraphLink[];
  /** Outgoing arcs per element, in link order. Every element has an entry. */
  readonly arcs: ReadonlyMap<string, readonly Arc[]>;
  readonly buses: readonly GraphBus[];
}

export function buildGraph(block: DiagramBlock): DiagramGraph {
  const index = new Map(block.elements.map((e, i) => [e.name.key, i]));
  const children = new Map<string, string[]>(block.elements.map((e) => [e.name.key, []]));
  for (const e of block.elements) {
    if (e.parent !== undefined) children.get(e.parent)?.push(e.name.key);
  }
  const parentOf = new Map(block.elements.map((e) => [e.name.key, e.parent]));
  const depthOf = (key: string): number => {
    let depth = 0;
    // The parser has broken every cycle (DL0405), so this ends; the bound is a safeguard.
    for (let p = parentOf.get(key); p !== undefined && depth <= block.elements.length; p = parentOf.get(p)) {
      depth++;
    }
    return depth;
  };

  const nodes = new Map<string, GraphNode>();
  for (const e of block.elements) {
    const kids = children.get(e.name.key) ?? [];
    nodes.set(e.name.key, {
      key: e.name.key,
      label: e.name.text,
      index: index.get(e.name.key) ?? 0,
      parent: e.parent,
      children: kids,
      depth: depthOf(e.name.key),
      isContainer: kids.length > 0,
    });
  }

  const links: GraphLink[] = block.wires.map((w, n) => ({
    id: `w${n}`,
    kind: 'wire',
    from: w.from.key,
    to: w.to.key,
    bidirectional: w.direction === '<->',
  }));
  const buses: GraphBus[] = block.buses.map((bus, rail) => {
    const ids: string[] = [];
    const taps: string[] = [];
    bus.links.forEach((c, n) => {
      const id = `b${rail}.${n}`;
      ids.push(id);
      links.push({
        id,
        kind: 'bus',
        bus: bus.label.key,
        from: c.from.key,
        to: c.to.key,
        bidirectional: c.direction === '<->',
      });
      for (const end of [c.from.key, c.to.key]) if (!taps.includes(end)) taps.push(end);
    });
    return { key: bus.label.key, label: bus.label.text, rail, links: ids, taps };
  });

  const arcs = new Map<string, Arc[]>(block.elements.map((e) => [e.name.key, []]));
  for (const l of links) {
    arcs.get(l.from)?.push({ link: l.id, from: l.from, to: l.to });
    if (l.bidirectional) arcs.get(l.to)?.push({ link: l.id, from: l.to, to: l.from });
  }

  return {
    diagramId: block.diagramId ?? block.id,
    layout: block.layout,
    nodes,
    roots: block.elements.filter((e) => e.parent === undefined).map((e) => e.name.key),
    links,
    arcs,
    buses,
  };
}

/** The containers around `key`, innermost first. */
export function ancestors(graph: DiagramGraph, key: string): string[] {
  const out: string[] = [];
  for (let p = graph.nodes.get(key)?.parent; p !== undefined; p = graph.nodes.get(p)?.parent) {
    if (out.includes(p)) break;
    out.push(p);
  }
  return out;
}

/** Every element inside `key`, at any depth: each child, then its own descendants (pre-order). */
export function descendants(graph: DiagramGraph, key: string): string[] {
  const out: string[] = [];
  const visit = (k: string): void => {
    for (const child of graph.nodes.get(k)?.children ?? []) {
      if (out.includes(child)) continue;
      out.push(child);
      visit(child);
    }
  };
  visit(key);
  return out;
}
