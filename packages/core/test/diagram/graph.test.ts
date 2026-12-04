/**
 * Diagram graph model (WBS 5.1.1, FR-50): containment, directed links, buses with taps, for the
 * reference sample and the network fixture, plus nesting and the degenerate cases.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Block, DiagramBlock } from '../../src/ast.js';
import {
  ancestors,
  buildGraph,
  descendants,
  type Arc,
  type DiagramGraph,
  type GraphBus,
  type GraphLink,
  type GraphNode,
} from '../../src/diagram/graph.js';
import { parseDiagram } from '../../src/parse/diagram.js';
import { parse } from '../../src/parse/document.js';
import { scan, type FenceNode } from '../../src/scan.js';

/** The first diagram in a fixture, at any depth (diagrams may sit inside pages). */
function fixtureDiagram(name: string): DiagramBlock {
  const doc = parse(readFileSync(new URL(`../../../../demo/fixtures/${name}.md`, import.meta.url), 'utf8'));
  const find = (blocks: readonly Block[]): DiagramBlock | undefined => {
    for (const b of blocks) {
      if (b.type === 'diagram') return b;
      if (b.type === 'page') {
        const inner = find(b.children);
        if (inner) return inner;
      }
    }
    return undefined;
  };
  const d = find(doc.blocks);
  if (!d) throw new Error(`no diagram in ${name}`);
  return d;
}

const graphOf = (body: string[]): DiagramGraph => {
  const fence = scan(['```diagram', ...body, '```', ''].join('\n')).children[0] as FenceNode;
  return buildGraph(parseDiagram(fence, 0).block);
};
const arcs = (g: DiagramGraph, key: string): string[] =>
  (g.arcs.get(key) ?? []).map((a: Arc) => `${a.to} (${a.link})`);

describe('graph: reference sample (FR-50, FR-52)', () => {
  const g = buildGraph(fixtureDiagram('aqa-7517'));

  it('keeps every element, in declaration order, with its containment', () => {
    expect([...g.nodes.keys()]).toEqual(['cpu', 'cu', 'pc', 'mar', 'mdr', 'cir', 'main memory']);
    expect(g.diagramId).toBe('cpu');
    expect(g.roots).toEqual(['cpu', 'main memory']);
    const cpu: GraphNode | undefined = g.nodes.get('cpu');
    expect(cpu?.children).toEqual(['cu', 'pc', 'mar', 'mdr', 'cir']);
    expect(cpu?.isContainer).toBe(true);
    expect(cpu?.depth).toBe(0);
    expect(g.nodes.get('pc')).toMatchObject({ label: 'PC', parent: 'cpu', depth: 1, isContainer: false });
    expect(g.nodes.get('main memory')?.label).toBe('Main Memory');
  });

  it('has two wires and three buses in rail order, with their taps', () => {
    expect(g.links.filter((l) => l.kind === 'wire').map((l) => `${l.from}->${l.to}`)).toEqual([
      'pc->mar',
      'mdr->cir',
    ]);
    expect(g.buses.map((b: GraphBus) => [b.rail, b.label, b.taps])).toEqual([
      [0, 'address', ['mar', 'main memory']],
      [1, 'data', ['mdr', 'main memory']],
      [2, 'control', ['cu', 'main memory']],
    ]);
  });

  it('follows declared directions: one arc for ->, one each way for <-> (D-025)', () => {
    expect(arcs(g, 'pc')).toEqual(['mar (w0)']);
    expect(arcs(g, 'mar')).toEqual(['main memory (b0.0)']);
    expect(arcs(g, 'main memory')).toEqual(['mdr (b1.0)', 'cu (b2.0)']);
    expect(arcs(g, 'cir')).toEqual([]);
    expect(arcs(g, 'cpu')).toEqual([]);
  });
});

describe('graph: network fixture (FR-62 groundwork)', () => {
  const g = buildGraph(fixtureDiagram('network'));

  it('is five top-level elements joined by two-way wires', () => {
    expect(g.layout).toBe('flow');
    expect(g.roots).toEqual(['client', 'router a', 'router b', 'router c', 'server']);
    expect(g.buses).toEqual([]);
    expect(g.links.every((l: GraphLink) => l.kind === 'wire' && l.bidirectional)).toBe(true);
  });

  it('has the two equally short routes from Client to Server', () => {
    // Breadth-first over arcs: routing proper (via, ambiguity) is 6.1.2.
    const shortest: string[][] = [];
    let frontier: string[][] = [['client']];
    while (frontier.length > 0 && shortest.length === 0) {
      const next: string[][] = [];
      for (const path of frontier) {
        for (const arc of g.arcs.get(path.at(-1) as string) ?? []) {
          if (path.includes(arc.to)) continue;
          const route = [...path, arc.to];
          (arc.to === 'server' ? shortest : next).push(route);
        }
      }
      frontier = next;
    }
    expect(shortest.map((p) => p.join(' > '))).toEqual([
      'client > router a > router b > server',
      'client > router a > router c > server',
    ]);
  });
});

describe('graph: nesting and edge cases', () => {
  const g = graphOf([
    'box CPU: Control Unit, Registers, ALU',
    'box Registers: PC, MAR',
    'box CPU: Cache',
    'box Main Memory',
    'bus data: MAR -> Main Memory, Cache <- Main Memory',
    'bus data: Registers <-> Main Memory',
  ]);

  it('nests boxes, and repeated boxes add children (grammar §2.1)', () => {
    expect(g.nodes.get('cpu')?.children).toEqual(['control unit', 'registers', 'alu', 'cache']);
    expect(g.nodes.get('mar')?.depth).toBe(2);
    expect(ancestors(g, 'mar')).toEqual(['registers', 'cpu']);
    expect(descendants(g, 'cpu')).toEqual(['control unit', 'registers', 'pc', 'mar', 'alu', 'cache']);
    expect(g.nodes.get('registers')?.isContainer).toBe(true);
  });

  it('joins lines with one bus label into one bus; `<-` is reversed; a container can be a tap', () => {
    expect(g.buses).toHaveLength(1);
    expect(g.buses[0]?.links).toEqual(['b0.0', 'b0.1', 'b0.2']);
    expect(g.buses[0]?.taps).toEqual(['mar', 'main memory', 'cache', 'registers']);
    expect(g.links.find((l) => l.id === 'b0.1')).toMatchObject({ from: 'main memory', to: 'cache' });
  });

  it('builds an empty graph from an empty diagram', () => {
    const empty = graphOf([]);
    expect(empty.nodes.size).toBe(0);
    expect(empty.links).toEqual([]);
    expect(empty.roots).toEqual([]);
  });

  it('is deterministic: the same input gives the same graph (NFR-09)', () => {
    const again = graphOf([
      'box CPU: Control Unit, Registers, ALU',
      'box Registers: PC, MAR',
      'box CPU: Cache',
      'box Main Memory',
      'bus data: MAR -> Main Memory, Cache <- Main Memory',
      'bus data: Registers <-> Main Memory',
    ]);
    expect(JSON.stringify([...again.nodes])).toBe(JSON.stringify([...g.nodes]));
    expect(JSON.stringify([...again.arcs])).toBe(JSON.stringify([...g.arcs]));
  });
});
