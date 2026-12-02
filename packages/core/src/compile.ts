/**
 * compile(): source → HTML (WBS 2.5.1, ADR 005, FR-06, NFR-09).
 *
 * The host renders all prose in **one pass** (risk R-18): every Dialect block and page boundary
 * is replaced by a placeholder paragraph, the whole prose document is rendered once, and the
 * output is split at the placeholders. Reference links, footnotes and other document-wide
 * Markdown therefore work across Dialect blocks. If a host plugin (or an unclosed HTML comment
 * with `html: true`) swallows a placeholder, prose falls back to one render per chunk.
 *
 * Output is deterministic: the same input gives the same bytes.
 */
import type { Block, DialectDocument, Diagnostic, LinkResult, PageBlock } from './ast.js';
import { sortDiagnostics } from './format.js';
import { link } from './link.js';
import { parse } from './parse/document.js';
import {
  pageClose,
  pageOpen,
  renderAnimation,
  renderDiagram,
  renderFallback,
  renderSource,
  renderTree,
  type RenderContext,
} from './render/blocks.js';

/** What the core needs from the host's Markdown engine (ADR 005, as amended by D-056). */
export interface MarkdownHost {
  /** Block Markdown → HTML. Raw HTML must be escaped unless the author opted in (D-016). */
  renderBlocks(markdown: string): string;
}

export interface CompileOptions {
  /** File name for diagnostics. */
  readonly file?: string;
}

export interface CompileResult {
  readonly html: string;
  readonly diagnostics: readonly Diagnostic[];
  readonly document: DialectDocument;
  readonly links: LinkResult;
  /** True when prose had to be rendered chunk by chunk (a placeholder did not survive). */
  readonly proseFallback: boolean;
}

type Piece =
  | { readonly kind: 'block'; readonly block: Exclude<Block, { type: 'markdown' } | PageBlock> }
  | { readonly kind: 'open'; readonly page: PageBlock; readonly depth: number }
  | { readonly kind: 'close'; readonly page: PageBlock };

export function compile(source: string, host: MarkdownHost, options: CompileOptions = {}): CompileResult {
  const doc = parse(source, options);
  const links = link(doc);
  const animationNumbers = new Map<string, number>();
  const ctx: RenderContext = {
    links,
    pages: new Map(links.pages.map((p) => [p.pageId, p])),
    animationNumbers,
  };

  // Flatten: prose chunks between pieces.
  const prose: string[] = [''];
  const pieces: Piece[] = [];
  const walk = (blocks: readonly Block[], depth: number): void => {
    for (const block of blocks) {
      if (block.type === 'markdown') {
        prose[prose.length - 1] += block.source;
      } else if (block.type === 'page') {
        pieces.push({ kind: 'open', page: block, depth });
        prose.push('');
        walk(block.children, depth + 1);
        pieces.push({ kind: 'close', page: block });
        prose.push('');
      } else {
        if (block.type === 'animation') animationNumbers.set(block.id, animationNumbers.size + 1);
        pieces.push({ kind: 'block', block });
        prose.push('');
      }
    }
  };
  walk(doc.blocks, 0);

  const { chunks, fallback } = renderProse(prose, host, source);
  let html = chunks[0] ?? '';
  pieces.forEach((piece, k) => {
    html += renderPiece(piece, ctx, source) + (chunks[k + 1] ?? '');
  });

  return {
    html,
    diagnostics: sortDiagnostics([...doc.diagnostics, ...links.diagnostics]),
    document: doc,
    links,
    proseFallback: fallback,
  };
}

function renderPiece(piece: Piece, ctx: RenderContext, source: string): string {
  if (piece.kind === 'open') return pageOpen(piece.page, piece.depth, ctx);
  if (piece.kind === 'close') return pageClose(piece.page, ctx);
  const block = piece.block;
  switch (block.type) {
    case 'tree':
      return renderTree(block, ctx);
    case 'diagram':
      return renderDiagram(block);
    case 'animation': {
      const target = ctx.links.animationTargets[block.id];
      // DL0502: an animation without a diagram is shown as its source text.
      return target === undefined
        ? renderSource(source.slice(block.span.start.offset, block.span.end.offset), 'animation', block.id)
        : renderAnimation(block, target, ctx);
    }
    case 'source-fallback':
      return renderFallback(block);
  }
}

/**
 * Renders the prose chunks. `chunks[k]` is the HTML of `prose[k]`, the prose before piece k.
 */
function renderProse(
  prose: readonly string[],
  host: MarkdownHost,
  source: string,
): { chunks: string[]; fallback: boolean } {
  if (prose.length === 1) return { chunks: [renderChunk(prose[0] as string, host)], fallback: false };
  const token = placeholderToken(source);
  const joined = prose.map((chunk, k) => (k === 0 ? chunk : `\n\n${token}${k - 1}\n\n${chunk}`)).join('');
  const html = host.renderBlocks(joined);
  const marker = new RegExp(`<p(?:\\s[^>]*)?>\\s*${token}(\\d+)\\s*</p>\\n?`, 'g');
  const chunks: string[] = [];
  let last = 0;
  let expected = 0;
  for (const m of html.matchAll(marker)) {
    if (Number(m[1]) !== expected) return renderEach(prose, host);
    chunks.push(html.slice(last, m.index));
    last = m.index + m[0].length;
    expected++;
  }
  if (expected !== prose.length - 1) return renderEach(prose, host);
  chunks.push(html.slice(last));
  return { chunks, fallback: false };
}

function renderEach(prose: readonly string[], host: MarkdownHost): { chunks: string[]; fallback: boolean } {
  return { chunks: prose.map((chunk) => renderChunk(chunk, host)), fallback: true };
}

function renderChunk(chunk: string, host: MarkdownHost): string {
  return chunk.trim() === '' ? '' : host.renderBlocks(chunk);
}

/** A letters-only token that does not occur in the source (deterministic). */
function placeholderToken(source: string): string {
  const lower = source.toLowerCase();
  let token = 'dlblockmarker';
  while (lower.includes(token)) token += 'q';
  return token;
}
