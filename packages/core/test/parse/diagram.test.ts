import { readFileSync } from 'node:fs';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { DiagramBlock, PageBlock } from '../../src/ast.js';
import { parseDiagram } from '../../src/parse/diagram.js';
import { lex } from '../../src/parse/lexer.js';
import { parse } from '../../src/parse/document.js';
import { scan, type FenceNode } from '../../src/scan.js';

const diagram = (body: string[], info = '') => {
  const source = ['```diagram' + (info ? ' ' + info : ''), ...body, '```', ''].join('\n');
  const fence = scan(source).children[0] as FenceNode;
  return { source, ...parseDiagram(fence, 0) };
};
const names = (d: DiagramBlock) => d.elements.map((e) => e.name.text);
const parents = (d: DiagramBlock) =>
  Object.fromEntries(d.elements.filter((e) => e.parent).map((e) => [e.name.key, e.parent]));
const links = (cs: DiagramBlock['wires']) => cs.map((c) => `${c.from.text} ${c.direction} ${c.to.text}`);
const codes = (r: { diagnostics: readonly { code: string }[] }) => r.diagnostics.map((d) => d.code);

describe('diagram: reference sample (FR-50)', () => {
  const doc = parse(readFileSync(new URL('../../../../demo/fixtures/aqa-7517.md', import.meta.url), 'utf8'));
  const d = (doc.blocks[3] as PageBlock).children[1] as DiagramBlock;

  it('has 7 elements, 2 wires and 3 buses', () => {
    expect(names(d)).toEqual(['CPU', 'CU', 'PC', 'MAR', 'MDR', 'CIR', 'Main Memory']);
    expect(parents(d)).toEqual({ cu: 'cpu', pc: 'cpu', mar: 'cpu', mdr: 'cpu', cir: 'cpu' });
    expect(links(d.wires)).toEqual(['PC -> MAR', 'MDR -> CIR']);
    expect(d.buses.map((b) => [b.label.text, links(b.links)])).toEqual([
      ['address', ['MAR -> Main Memory']],
      ['data', ['MDR <-> Main Memory']],
      ['control', ['CU <-> Main Memory']],
    ]);
    expect([d.id, d.diagramId, d.layout]).toEqual(['diagram0', 'cpu', 'bus']);
    expect(doc.diagnostics).toEqual([]);
  });
});

describe('diagram: names (FR-51)', () => {
  it('reads multi-word names, quoted names with escapes, and matches names case-insensitively', () => {
    const r = diagram([
      'box Main   Memory',
      'box "Bus: I/O" ',
      'box "say \\"hi\\""',
      'box 4-bit adder',
      'wire main memory -> "BUS: I/O"',
    ]);
    expect(names(r.block)).toEqual(['Main Memory', 'Bus: I/O', 'say "hi"', '4-bit adder']);
    expect(links(r.block.wires)).toEqual(['main memory -> BUS: I/O']);
    expect(r.block.wires[0]?.from.key).toBe('main memory');
    expect(codes(r)).toEqual([]);
  });

  it('handles a very long label', () => {
    const long = 'Direct memory access controller with its own address and count registers';
    const r = diagram([`box ${long}`, 'box RAM', `wire ${long} <-> RAM`]);
    expect(names(r.block)[0]).toBe(long);
    expect(r.block.wires).toHaveLength(1);
  });

  it('splits arrows from names even without spaces, but keeps hyphens inside names', () => {
    expect(lex('a->b-c<->d<-e~>f').map((t) => t.text)).toEqual([
      'a',
      '->',
      'b-c',
      '<->',
      'd',
      '<-',
      'e',
      '~>',
      'f',
    ]);
  });

  it('ignores comments outside quotes only', () => {
    const r = diagram(['box "A # not a comment" # a comment', '# whole-line comment']);
    expect(names(r.block)).toEqual(['A # not a comment']);
  });

  it('suggests the nearest declared name for a typo (DL0402) and drops the connection', () => {
    const r = diagram(['box PC', 'box MAR', 'wire PC -> MAR2']);
    expect(r.block.wires).toEqual([]);
    expect(r.diagnostics.map((d) => [d.code, d.message, d.suggestion])).toEqual([
      ['DL0402', 'unknown element `MAR2` in wire', 'did you mean `MAR`?'],
    ]);
    expect(r.source.slice(r.diagnostics[0]?.span.start.offset, r.diagnostics[0]?.span.end.offset)).toBe(
      'MAR2',
    );
  });
});

describe('diagram: meaning (grammar §2)', () => {
  it('nests boxes, adds children on repeated boxes, and lets wires come before boxes', () => {
    const r = diagram([
      'wire PC -> MAR',
      'box CPU: Control Unit, Registers',
      'box Registers: PC, MAR,',
      'box CPU: ALU',
    ]);
    expect(parents(r.block)).toEqual({
      'control unit': 'cpu',
      registers: 'cpu',
      pc: 'registers',
      mar: 'registers',
      alu: 'cpu',
    });
    expect(r.block.wires).toHaveLength(1);
    expect(codes(r)).toEqual([]);
  });

  it('normalises `<-` to `->` with the ends swapped', () => {
    expect(links(diagram(['box A', 'box B', 'wire A <- B']).block.wires)).toEqual(['B -> A']);
  });

  it('merges bus lines with the same label, in first-appearance order, with several links per line', () => {
    const r = diagram([
      'box A',
      'box B',
      'box C',
      'bus data: A <-> B',
      'bus Address: A -> C, B -> C',
      'bus DATA: C <-> B',
    ]);
    expect(r.block.buses.map((b) => [b.label.text, links(b.links)])).toEqual([
      ['data', ['A <-> B', 'C <-> B']],
      ['Address', ['A -> C', 'B -> C']],
    ]);
  });

  it('keeps the first parent (DL0404)', () => {
    const r = diagram(['box CPU: PC', 'box ALU: PC']);
    expect(parents(r.block)).toEqual({ pc: 'cpu' });
    expect(r.diagnostics.map((d) => d.message)).toEqual(['`PC` is already inside `CPU`']);
  });

  it('ignores the edge that closes a containment cycle (DL0405)', () => {
    const r = diagram(['box A: B', 'box B: C', 'box C: A', 'box D: D']);
    expect(parents(r.block)).toEqual({ b: 'a', c: 'b' });
    expect(r.diagnostics.map((d) => [d.code, d.message])).toEqual([
      ['DL0405', 'containment cycle: A → B → C → A'],
      ['DL0405', 'containment cycle: D → D'],
    ]);
  });

  it('drops self-connections (DL0406) and repeated wires in either direction (DL0407)', () => {
    const r = diagram([
      'box PC',
      'box MAR',
      'wire PC -> PC',
      'wire PC -> MAR',
      'wire MAR -> PC',
      'bus b: PC -> MAR',
    ]);
    expect(links(r.block.wires)).toEqual(['PC -> MAR']);
    expect(r.block.buses).toHaveLength(1); // a bus may link the same pair
    expect(codes(r)).toEqual(['DL0406', 'DL0407']);
  });

  it('does not draw a bus whose links were all dropped', () => {
    const r = diagram(['box A', 'bus x: A -> Nope']);
    expect(r.block.buses).toEqual([]);
    expect(codes(r)).toEqual(['DL0402']);
  });
});

describe('diagram: reserved syntax (FR-54, FR-57)', () => {
  it('accepts layout=tree and layout=grid with DL0408, using bus', () => {
    for (const layout of ['tree', 'grid']) {
      const r = diagram(['box A'], `layout=${layout}`);
      expect(r.block.layout).toBe('bus');
      expect(codes(r)).toEqual(['DL0408']);
    }
    expect(diagram(['box A'], 'layout=flow').block.layout).toBe('flow');
    expect(codes(diagram(['box A'], 'layout=radial'))).toEqual(['DL0102']);
  });

  it('ignores `at` with DL0409', () => {
    const r = diagram(['box PC', 'at PC: row 1, col 2']);
    expect(names(r.block)).toEqual(['PC']);
    expect(codes(r)).toEqual(['DL0409']);
  });

  it('parses `name[index]` with DL0410, keeping the index and treating it as the element', () => {
    const r = diagram(['box Main Memory', 'box MDR', 'wire Main Memory[0] -> MDR']);
    expect(r.block.wires[0]?.from).toEqual(expect.objectContaining({ key: 'main memory', index: 0 }));
    expect(r.diagnostics.map((d) => [d.code, d.message])).toEqual([
      ['DL0410', 'addressed memory is not supported yet; treated as `Main Memory`'],
    ]);
  });
});

describe('diagram: errors never stop the rest (FR-18)', () => {
  it('reports unknown keywords with a suggestion (DL0401)', () => {
    const r = diagram(['box A', 'box B', 'buss data: A <-> B', 'draw A']);
    expect(r.diagnostics.map((d) => [d.code, d.suggestion])).toEqual([
      ['DL0401', 'did you mean `bus`?'],
      ['DL0401', 'lines start with `box`, `wire` or `bus`'],
    ]);
    expect(names(r.block)).toEqual(['A', 'B']);
  });

  it.each([
    ['wire PC MAR', 'line not understood: expected `->`, `<-` or `<->`'],
    ['wire PC ->', 'line not understood: expected an element name after the arrow'],
    [
      'wire PC -> MAR -> CIR',
      'line not understood: expected the end of the line (one connection per `wire`)',
    ],
    ['wire PC ~> MAR', 'line not understood: expected `->`, `<-` or `<->`'],
    ['box "A" "B": C', 'line not understood: expected `:` before the list of children'],
    ['box CPU: PC "MAR"', 'line not understood: expected `,` between child names'],
    ['box CPU: PC MAR, , CIR', 'line not understood: expected a child name'],
    ['box CPU PC: "MAR', 'line not understood: unterminated quoted name'],
    ['bus data MDR <-> RAM', 'line not understood: expected `:` after the bus label'],
    ['bus data: MDR <-> RAM MAR -> RAM', 'line not understood: expected `,` between links'],
    [': x', 'line not understood: expected `box`, `wire` or `bus` at the start of the line'],
    ['box ""', 'line not understood: expected a box name'],
  ])('%s → DL0414', (line, message) => {
    const r = diagram(['box PC', 'box MAR', 'box CIR', 'box RAM', 'box MDR', line, 'box After']);
    expect(r.diagnostics.map((d) => [d.code, d.message])).toEqual([['DL0414', message]]);
    expect(names(r.block)).toContain('After');
  });

  it('warns about an empty diagram (DL0403) and a crowded one (DL0411)', () => {
    expect(codes(diagram(['# only a comment']))).toEqual(['DL0403']);
    const many = Array.from({ length: 41 }, (_, k) => `box E${k}`);
    expect(codes(diagram(many))).toEqual(['DL0411']);
  });

  it('warns once that buses become wires in layout=flow (DL0413)', () => {
    expect(codes(diagram(['box A', 'box B', 'bus x: A -> B', 'bus y: B -> A'], 'layout=flow'))).toEqual([
      'DL0413',
    ]);
  });

  it('never throws on arbitrary lines', () => {
    const piece = fc.constantFrom(
      'box',
      'wire',
      'bus',
      'at',
      'A',
      'B c',
      '"q',
      '"x"',
      ':',
      ',',
      '->',
      '<-',
      '<->',
      '~>',
      '[',
      ']',
      '0',
      '#',
      ' ',
      'via',
      '=',
    );
    fc.assert(
      fc.property(
        fc.array(
          fc.array(piece, { maxLength: 8 }).map((p) => p.join(' ')),
          { maxLength: 12 },
        ),
        (lines) => {
          const r = diagram(lines);
          for (const d of r.diagnostics) expect(d.span.end.offset).toBeLessThanOrEqual(r.source.length);
          for (const w of [...r.block.wires, ...r.block.buses.flatMap((b) => b.links)]) {
            expect(r.block.elements.some((e) => e.name.key === w.from.key)).toBe(true);
            expect(w.from.key).not.toBe(w.to.key);
          }
        },
      ),
      { numRuns: 3000 },
    );
  });
});

describe('diagram: spans stay inside the document', () => {
  it('points a missing token at the last character when there is no final newline', () => {
    const source = '```diagram\nbox A\nwire';
    const fence = scan(source).children[0] as FenceNode;
    const d = parseDiagram(fence, 0).diagnostics[0];
    expect(d?.code).toBe('DL0414');
    expect(d && source.slice(d.span.start.offset, d.span.end.offset)).toBe('e');
  });
});
