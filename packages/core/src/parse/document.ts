/**
 * Document parser (WBS 2.2.3): turns the scan tree into the Dialect AST.
 *
 *  - Markdown runs become `markdown` blocks (rendered by the host).
 *  - `:::page` containers become `page` blocks with their own children (FR-02, D-008, D-049).
 *  - Fences go to their language parser.
 *
 * Linking (page ↔ tree node, duplicates, orphans) is a separate pass (WBS 2.3.x).
 * Never throws.
 */
import type { Block, DialectDocument, Diagnostic, PageBlock } from '../ast.js';
import { diagnostic } from '../diagnostics.js';
import { sortDiagnostics } from '../format.js';
import { readFrontMatter } from '../front-matter.js';
import { scan, type FenceNode, type PageNode, type ScanNode } from '../scan.js';
import { makeTitle } from '../title.js';
import { parseAnimation } from './animation.js';
import { parseDiagram } from './diagram.js';
import { parseTree } from './tree.js';

/** Options for `parse`. */
export interface ParseOptions {
  /** File name, carried into the document for diagnostics. */
  readonly file?: string;
}

/**
 * Parses a document into its blocks, with diagnostics. Does not link or render: see `link` and
 * `compile`. Never throws because of the document.
 */
export function parse(source: string, options: ParseOptions = {}): DialectDocument {
  const scanned = scan(source);
  const fm = readFrontMatter(scanned.frontMatter);
  const diagnostics: Diagnostic[] = [...scanned.diagnostics, ...fm.diagnostics];
  const counters = { tree: 0, page: 0, diagram: 0, animation: 0, fallback: 0 };
  const slice = (n: ScanNode): string => source.slice(n.span.start.offset, n.span.end.offset);

  const fence = (node: FenceNode): Block | undefined => {
    switch (node.language) {
      case 'tree': {
        const result = parseTree(node, counters.tree++);
        diagnostics.push(...result.diagnostics);
        return result.block;
      }
      case 'diagram': {
        const result = parseDiagram(node, counters.diagram++);
        diagnostics.push(...result.diagnostics);
        return result.block;
      }
      case 'animation': {
        const result = parseAnimation(node, counters.animation++);
        diagnostics.push(...result.diagnostics);
        if (result.block.target !== undefined) return result.block;
        // DL0501: without `for=` the block renders as its source text.
        return {
          type: 'source-fallback',
          id: result.block.id,
          language: 'animation',
          source: slice(node),
          reason: 'DL0501',
          span: node.span,
        };
      }
    }
  };

  const page = (node: PageNode): PageBlock => {
    const id = `page${counters.page++}`;
    let title: PageBlock['title'];
    if (node.title === '') {
      diagnostics.push(
        diagnostic('DL0301', '`:::page` has no title', node.openSpan, {
          suggestion:
            'add the title of the tree node it belongs to, e.g. `:::page 4.7 Computer organisation`',
        }),
      );
    } else {
      const made = makeTitle(node.title, node.titleSpan);
      diagnostics.push(...made.diagnostics);
      title = made.title;
    }
    return {
      type: 'page',
      id,
      ...(title ? { title } : {}),
      fenceLength: node.fenceLength,
      children: blocks(node.children),
      span: node.span,
    };
  };

  /** FR-18: a bug while parsing one block shows that block as source (DL0901); the rest renders. */
  const internalError = (node: FenceNode | PageNode, mark: number): Block => {
    diagnostics.length = mark;
    diagnostics.push(
      diagnostic('DL0901', 'internal error while processing this block; please report it', node.openSpan, {
        suggestion: 'the block is shown as its source text',
      }),
    );
    return {
      type: 'source-fallback',
      id: `fallback${counters.fallback++}`,
      language: node.kind === 'page' ? 'page' : node.language,
      source: slice(node),
      reason: 'DL0901',
      span: node.span,
    };
  };

  const blocks = (nodes: readonly ScanNode[]): Block[] => {
    const out: Block[] = [];
    for (const node of nodes) {
      if (node.kind === 'markdown') {
        out.push({ type: 'markdown', source: slice(node), span: node.span });
        continue;
      }
      const mark = diagnostics.length;
      try {
        const block = node.kind === 'page' ? page(node) : fence(node);
        if (block) out.push(block);
      } catch {
        out.push(internalError(node, mark));
      }
    }
    return out;
  };

  const result = blocks(scanned.children);
  const sorted = sortDiagnostics(diagnostics);
  return {
    ...(options.file !== undefined ? { file: options.file } : {}),
    frontMatter: fm.frontMatter,
    blocks: result,
    diagnostics: sorted,
  };
}
