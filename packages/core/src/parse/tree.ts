/**
 * Tree parser (WBS 2.2.2, grammar §3, FR-01, FR-03).
 *
 * The first non-blank line is the root; list items below it form the tree by indentation.
 * Never throws: every problem is a diagnostic, and as much of the tree as possible is kept.
 */
import type { Diagnostic, NodeId, SourceSpan, Title, TreeBlock, TreeLayout } from '../ast.js';
import { readAttributes, type AttributeSpec } from '../attributes.js';
import { diagnostic } from '../diagnostics.js';
import type { ContentLine, FenceNode } from '../scan.js';
import { measureIndent } from '../text.js';
import { makeTitle } from '../title.js';

/** Default levels expanded (D-014). */
const DEFAULT_OPEN = 2;

const openValue: AttributeSpec<number | 'all'> = {
  parse: (raw) => (raw === 'all' ? 'all' : /^[1-9]\d{0,2}$/.test(raw) ? Number(raw) : undefined),
  rule: '`all` or a whole number from 1 to 999',
};
const layoutValue: AttributeSpec<TreeLayout> = {
  parse: (raw) => (raw === 'chart' || raw === 'outline' ? raw : undefined),
  rule: '`chart` or `outline`',
};
const treeAttributes = { open: openValue, layout: layoutValue } as const;

const ITEM = /^([-*+])(?:([ \t]+)(.*))?$/s; // `s`: see scan.ts

interface Node {
  readonly id: NodeId;
  readonly title: Title;
  readonly depth: number;
  readonly children: Node[];
  readonly span: SourceSpan;
}

interface Level {
  readonly indent: number;
  readonly node: Node;
}

interface Line {
  readonly source: ContentLine;
  readonly indent: number;
  /** Index in `source.text` where the line's content (marker or text) starts. */
  readonly contentAt: number;
  readonly marker: boolean;
  /** Title text as written (trimmed), and where it starts in `source.text`. */
  readonly title: string;
  readonly titleAt: number;
}

interface TreeResult {
  /** Absent for an empty tree (DL0201). */
  readonly block?: TreeBlock;
  readonly diagnostics: readonly Diagnostic[];
}

/** Parses a ` ```tree ` fence. `index` numbers trees in document order, for stable ids. */
export function parseTree(fence: FenceNode, index: number): TreeResult {
  const id = `tree${index}`;
  const attrs = readAttributes(fence.attributes, fence.attributesSpan, 'tree', treeAttributes);
  const diagnostics: Diagnostic[] = [...attrs.diagnostics];
  let next = 0;
  const newNode = (line: Line, depth: number): Node => {
    const span = charSpan(line.source, line.titleAt, line.titleAt + line.title.length);
    const made = makeTitle(line.title, span);
    diagnostics.push(...made.diagnostics);
    return {
      id: `${id}.n${next++}`,
      title: made.title,
      depth,
      children: [],
      span: charSpan(line.source, line.contentAt, line.titleAt + line.title.length),
    };
  };

  let root: Node | undefined;
  const stack: Level[] = [];
  /** The last item placed, for stray lines (DL0203). */
  let previous: Level | undefined;

  for (const source of fence.lines) {
    const line = readLine(source);
    if (!line) continue; // blank
    const lineSpan = charSpan(source, line.contentAt, source.text.length);

    if (line.title === '') {
      diagnostics.push(diagnostic('DL0205', 'empty list item ignored', lineSpan));
      continue;
    }

    if (!root) {
      if (line.marker) {
        diagnostics.push(
          diagnostic('DL0202', 'the first line is the root; its list marker was ignored', lineSpan, {
            suggestion: 'write the root without a marker, e.g. `AQA 7517`',
          }),
        );
      }
      root = newNode(line, 0);
      stack.push({ indent: -1, node: root });
      continue;
    }

    let parent: Node;
    let indent = line.indent;
    if (!line.marker) {
      diagnostics.push(
        diagnostic('DL0203', 'line is not a list item; treated as a sibling of the previous item', lineSpan, {
          suggestion: 'start the line with `- `',
        }),
      );
      if (previous) indent = previous.indent;
    }

    const top = stack.at(-1) as Level;
    if (indent > top.indent) {
      parent = top.node;
    } else {
      while (stack.length > 1 && (stack.at(-1) as Level).indent > indent) stack.pop();
      const level = stack.at(-1) as Level;
      if (stack.length > 1 && level.indent === indent) {
        stack.pop();
        parent = (stack.at(-1) as Level).node;
      } else {
        parent = level.node;
        if (stack.length > 1) {
          diagnostics.push(
            diagnostic(
              'DL0204',
              `inconsistent indentation; placed under \`${parent.title.text}\``,
              charSpan(source, 0, line.contentAt),
              { suggestion: 'indent each level by the same amount (2 spaces is usual)' },
            ),
          );
        }
      }
    }
    const node = newNode(line, parent.depth + 1);
    parent.children.push(node);
    previous = { indent, node };
    stack.push(previous);
  }

  if (!root) {
    diagnostics.push(
      diagnostic('DL0201', 'tree is empty', fence.openSpan, { suggestion: 'add a root line and list items' }),
    );
    return { diagnostics };
  }
  return {
    block: {
      type: 'tree',
      id,
      layout: attrs.values.layout ?? 'chart',
      open: attrs.values.open ?? DEFAULT_OPEN,
      root,
      span: fence.span,
    },
    diagnostics,
  };
}

function readLine(source: ContentLine): Line | undefined {
  const { columns, length } = measureIndent(source.text);
  const content = source.text.slice(length);
  if (content.trim() === '') return undefined;
  const item = ITEM.exec(content);
  if (item) {
    const rawTitle = item[3] ?? '';
    const lead = rawTitle.length - rawTitle.trimStart().length;
    const titleAt = length + 1 + (item[2]?.length ?? 0) + lead;
    return { source, indent: columns, contentAt: length, marker: true, title: rawTitle.trim(), titleAt };
  }
  return {
    source,
    indent: columns,
    contentAt: length,
    marker: false,
    title: content.trim(),
    titleAt: length,
  };
}

function charSpan(line: ContentLine, from: number, to: number): SourceSpan {
  return {
    start: { line: line.line, column: line.column + from, offset: line.offset + from },
    end: { line: line.line, column: line.column + to, offset: line.offset + to },
  };
}
