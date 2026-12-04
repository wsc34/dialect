/**
 * Diagram parser (WBS 2.2.4, grammar-diagram.md, FR-50, FR-51, FR-54, FR-57).
 *
 * Two passes: read every line (declarations, connections), then check connections against the
 * declared elements, so a wire may come before the box it names. A broken line never stops the
 * rest of the diagram (FR-18). Duplicate diagram ids are checked per document (WBS 2.3.3).
 */
import type {
  Bus,
  Connection,
  DiagramBlock,
  Diagnostic,
  ElementDecl,
  LayoutName,
  Name,
  SourceSpan,
} from '../ast.js';
import { idValue, readAttributes, textValue, type AttributeSpec } from '../attributes.js';
import { diagnostic } from '../diagnostics.js';
import type { FenceNode } from '../scan.js';
import { nearest, SuggestionBudget } from '../suggest.js';
import { Cursor, lex, problemSpan, spanOn, type Token } from './lexer.js';

/** More elements than this gives DL0411. */
const CROWDED = 40;

const layoutValue: AttributeSpec<LayoutName | 'tree' | 'grid'> = {
  parse: (raw) => (raw === 'bus' || raw === 'flow' || raw === 'tree' || raw === 'grid' ? raw : undefined),
  rule: '`bus` or `flow`',
};
const diagramAttributes = { id: idValue, layout: layoutValue, title: textValue } as const;

const KEYWORDS = ['box', 'wire', 'bus', 'at'] as const;

interface Element {
  readonly name: Name;
  parent?: string;
}

interface PendingConnection extends Connection {
  readonly kind: 'wire' | 'bus';
  readonly bus?: string;
}

interface DiagramResult {
  readonly block: DiagramBlock;
  readonly diagnostics: readonly Diagnostic[];
}

export function parseDiagram(fence: FenceNode, index: number): DiagramResult {
  const budget = new SuggestionBudget();
  const attrs = readAttributes(fence.attributes, fence.attributesSpan, 'diagram', diagramAttributes);
  const diagnostics: Diagnostic[] = [...attrs.diagnostics];
  let layout: LayoutName = 'bus';
  const requested = attrs.values.layout;
  if (requested === 'tree' || requested === 'grid') {
    diagnostics.push(
      diagnostic(
        'DL0408',
        `layout \`${requested}\` is not supported yet; using \`bus\``,
        attrs.spans.layout ?? fence.attributesSpan,
      ),
    );
  } else if (requested) {
    layout = requested;
  }

  const elements = new Map<string, Element>();
  const connections: PendingConnection[] = [];
  const busLabels = new Map<string, Name>();
  const declare = (name: Name): Element => {
    let element = elements.get(name.key);
    if (!element) {
      element = { name };
      elements.set(name.key, element);
    }
    return element;
  };
  const bad = (cursor: Cursor, expected: string, at?: Token): void => {
    const token = at ?? cursor.peek();
    const from = token?.from ?? cursor.line.text.length;
    diagnostics.push(
      diagnostic(
        'DL0414',
        `line not understood: expected ${expected}`,
        problemSpan(cursor.line, from, token?.to ?? from),
      ),
    );
  };

  /** Reads `name [ "[" integer "]" ]`; the index is reserved (DL0410). */
  const endpoint = (cursor: Cursor): Name | undefined => {
    const name = cursor.name();
    if (!name || name.key === '') return undefined;
    if (!cursor.accept('[')) return name;
    const number = cursor.next();
    const close = cursor.accept(']');
    if (number?.kind !== 'word' || !/^\d+$/.test(number.text) || !close) return undefined;
    const span: SourceSpan = { start: name.span.start, end: spanOn(cursor.line, 0, close.to).end };
    diagnostics.push(
      diagnostic('DL0410', `addressed memory is not supported yet; treated as \`${name.text}\``, span),
    );
    return { ...name, index: Number(number.text) };
  };

  /** Reads `endpoint arrow endpoint`, normalising `<-`. Returns undefined after reporting DL0414. */
  const link = (cursor: Cursor, kind: 'wire' | 'bus', bus?: string): PendingConnection | undefined => {
    const start = cursor.peek();
    const a = endpoint(cursor);
    if (!a) return (bad(cursor, 'an element name'), undefined);
    const arrow = cursor.next();
    if (arrow?.kind !== 'arrow' || arrow.text === '~>')
      return (bad(cursor, '`->`, `<-` or `<->`', arrow), undefined);
    const b = endpoint(cursor);
    if (!b) return (bad(cursor, 'an element name after the arrow'), undefined);
    const span = spanOn(cursor.line, start?.from ?? 0, b.span.end.offset - cursor.line.offset);
    const swap = arrow.text === '<-';
    return {
      kind,
      ...(bus !== undefined ? { bus } : {}),
      from: swap ? b : a,
      to: swap ? a : b,
      direction: arrow.text === '<->' ? '<->' : '->',
      span,
    };
  };

  for (const line of fence.lines) {
    const tokens = lex(line.text);
    if (tokens.length === 0) continue;
    const cursor = new Cursor(line, tokens);
    const error = tokens.find((t) => t.kind === 'error');
    if (error) {
      diagnostics.push(
        diagnostic('DL0414', `line not understood: ${error.text}`, spanOn(line, error.from, error.to)),
      );
      continue;
    }
    const head = cursor.next() as Token;
    const keyword = head.kind === 'word' ? head.text.toLowerCase() : '';
    if (!(KEYWORDS as readonly string[]).includes(keyword)) {
      if (head.kind !== 'word') {
        bad(cursor, '`box`, `wire` or `bus` at the start of the line', head);
        continue;
      }
      const guess = nearest(head.text, ['box', 'wire', 'bus']);
      diagnostics.push(
        diagnostic('DL0401', `unknown keyword \`${head.text}\``, spanOn(line, head.from, head.to), {
          suggestion: guess ? `did you mean \`${guess}\`?` : 'lines start with `box`, `wire` or `bus`',
        }),
      );
      continue;
    }

    if (keyword === 'at') {
      diagnostics.push(
        diagnostic(
          'DL0409',
          'manual placement is not supported yet; ignored',
          spanOn(line, head.from, line.text.length),
        ),
      );
      continue;
    }

    if (keyword === 'box') {
      const name = cursor.name();
      if (!name || name.key === '') {
        bad(cursor, 'a box name');
        continue;
      }
      const children: Name[] = [];
      let ok = true;
      if (cursor.accept(':')) {
        while (!cursor.done) {
          const child = cursor.name();
          if (!child || child.key === '') {
            bad(cursor, 'a child name');
            ok = false;
            break;
          }
          children.push(child);
          if (cursor.done) break;
          if (!cursor.accept(',')) {
            bad(cursor, '`,` between child names');
            ok = false;
            break;
          }
        }
      } else if (!cursor.done) {
        bad(cursor, '`:` before the list of children');
        ok = false;
      }
      if (!ok) continue;
      const box = declare(name);
      for (const childName of children) {
        const child = declare(childName);
        if (child === box || isAncestor(elements, child.name.key, box.name.key)) {
          const cycle = [...ancestry(elements, box.name.key).reverse(), child.name.text];
          diagnostics.push(
            diagnostic('DL0405', `containment cycle: ${cycle.join(' → ')}`, childName.span, {
              suggestion: `remove \`${childName.text}\` from this box`,
            }),
          );
        } else if (child.parent !== undefined && child.parent !== box.name.key) {
          const parent = elements.get(child.parent) as Element;
          diagnostics.push(
            diagnostic(
              'DL0404',
              `\`${child.name.text}\` is already inside \`${parent.name.text}\``,
              childName.span,
              {
                suggestion: 'an element can be in only one box',
              },
            ),
          );
        } else {
          child.parent = box.name.key;
        }
      }
      continue;
    }

    if (keyword === 'wire') {
      const c = link(cursor, 'wire');
      if (!c) continue;
      if (!cursor.done) {
        bad(cursor, 'the end of the line (one connection per `wire`)');
        continue;
      }
      connections.push(c);
      continue;
    }

    // bus <label>: link { , link }
    const label = cursor.name();
    if (!label || label.key === '') {
      bad(cursor, 'a bus label');
      continue;
    }
    if (!cursor.accept(':')) {
      bad(cursor, '`:` after the bus label');
      continue;
    }
    if (!busLabels.has(label.key)) busLabels.set(label.key, label);
    const links: PendingConnection[] = [];
    let ok = true;
    do {
      const c = link(cursor, 'bus', label.key);
      if (!c) {
        ok = false;
        break;
      }
      links.push(c);
    } while (cursor.accept(','));
    if (ok && !cursor.done) {
      bad(cursor, '`,` between links');
      ok = false;
    }
    if (ok) connections.push(...links);
  }

  // Pass 2: check connections against declarations.
  const declared = [...elements.values()].map((e) => e.name.text);
  const wires: Connection[] = [];
  const busLinks = new Map<string, Connection[]>();
  const wirePairs = new Set<string>();
  let flowBusWarned = false;
  for (const c of connections) {
    let ok = true;
    for (const end of [c.from, c.to]) {
      if (!elements.has(end.key)) {
        const guess = nearest(end.text, declared, undefined, budget);
        diagnostics.push(
          diagnostic('DL0402', `unknown element \`${end.text}\` in ${c.kind}`, end.span, {
            suggestion: guess ? `did you mean \`${guess}\`?` : `declare it with \`box ${end.text}\``,
          }),
        );
        ok = false;
      }
    }
    if (!ok) continue;
    if (c.from.key === c.to.key) {
      diagnostics.push(diagnostic('DL0406', `\`${c.from.text}\` is connected to itself; ignored`, c.span));
      continue;
    }
    const connection: Connection = { from: c.from, to: c.to, direction: c.direction, span: c.span };
    if (c.kind === 'wire') {
      const pair = [c.from.key, c.to.key].sort().join('\u0000');
      if (wirePairs.has(pair)) {
        diagnostics.push(
          diagnostic(
            'DL0407',
            `repeated wire between \`${c.from.text}\` and \`${c.to.text}\`; using the first`,
            c.span,
          ),
        );
        continue;
      }
      wirePairs.add(pair);
      wires.push(connection);
    } else {
      if (layout === 'flow' && !flowBusWarned) {
        diagnostics.push(diagnostic('DL0413', 'buses are drawn as wires in `layout=flow`', c.span));
        flowBusWarned = true;
      }
      const list = busLinks.get(c.bus as string) ?? [];
      list.push(connection);
      busLinks.set(c.bus as string, list);
    }
  }

  const buses: Bus[] = [...busLabels.values()]
    .filter((label) => busLinks.has(label.key))
    .map((label) => ({ label, links: busLinks.get(label.key) as Connection[] }));
  const elementList: ElementDecl[] = [...elements.values()].map((e) => ({
    name: e.name,
    ...(e.parent !== undefined ? { parent: e.parent } : {}),
  }));

  if (elementList.length === 0) {
    diagnostics.push(
      diagnostic('DL0403', 'diagram declares no elements', fence.openSpan, {
        suggestion: 'add `box <name>` lines',
      }),
    );
  } else if (layout === 'flow' && elementList.some((e) => e.parent !== undefined)) {
    // The flow template draws flat diagrams (D-091); the lists stay as the diagram.
    const child = elementList.find((e) => e.parent !== undefined) as ElementDecl;
    diagnostics.push(
      diagnostic(
        'DL0415',
        'containers are not drawn in `layout=flow`; the diagram is shown as a list',
        child.name.span,
        {
          suggestion: 'use `layout=bus`, or declare the elements without `box X: …`',
        },
      ),
    );
  }
  if (elementList.length > CROWDED) {
    diagnostics.push(
      diagnostic(
        'DL0411',
        `${elementList.length} elements; the layout may be crowded (more than ${CROWDED})`,
        fence.openSpan,
        {
          suggestion: 'split it into smaller diagrams',
        },
      ),
    );
  }

  return {
    block: {
      type: 'diagram',
      id: `diagram${index}`,
      ...(attrs.values.id !== undefined ? { diagramId: attrs.values.id } : {}),
      layout,
      ...(attrs.values.title !== undefined ? { title: attrs.values.title } : {}),
      elements: elementList,
      wires,
      buses,
      span: fence.span,
    },
    diagnostics,
  };
}

/** True if `ancestor` contains `key`, directly or indirectly. */
function isAncestor(elements: ReadonlyMap<string, Element>, ancestor: string, key: string): boolean {
  const seen = new Set<string>();
  for (
    let k: string | undefined = elements.get(key)?.parent;
    k !== undefined && !seen.has(k);
    k = elements.get(k)?.parent
  ) {
    if (k === ancestor) return true;
    seen.add(k);
  }
  return false;
}

/** Display names from `key` up to its outermost box. */
function ancestry(elements: ReadonlyMap<string, Element>, key: string): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  for (let k: string | undefined = key; k !== undefined && !seen.has(k); k = elements.get(k)?.parent) {
    names.push(elements.get(k)?.name.text ?? k);
    seen.add(k);
  }
  return names;
}
