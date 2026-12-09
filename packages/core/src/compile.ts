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
import {
  type Block,
  type DialectDocument,
  type Diagnostic,
  type DiagramStyle,
  type LinkResult,
  type PageBlock,
} from './ast.js';
import { diagnostic } from './diagnostics.js';
import { DIAGRAM_STYLES } from './front-matter.js';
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
import { makeIds, type Ids } from './render/html.js';
import { startState } from './animation/state.js';
import { enhanceTables } from './render/tables.js';

/** What the core needs from the host's Markdown engine (ADR 005, as amended by D-056). */
export interface MarkdownHost {
  /** Block Markdown → HTML. Raw HTML must be escaped unless the author opted in (D-016). */
  renderBlocks(markdown: string): string;
}

/** Options for `compile`. */
export interface CompileOptions {
  /** File name for diagnostics. */
  readonly file?: string;
  /**
   * Prefix for every HTML id and `#` link, `[a-z][a-z0-9-]*`, so several compiled documents can
   * share one page (e.g. the demo gallery). Joined with `_`, which slugs never contain.
   */
  readonly idPrefix?: string;
  /**
   * How diagrams and tree charts are drawn when the document's front matter does not say
   * (`diagram-style:`, D-120). Defaults to `classic`.
   */
  readonly diagramStyle?: DiagramStyle;
}

/** The compiled document: its HTML body and every diagnostic, sorted. */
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

/**
 * Never throws because of the document (FR-18, NFR-08): a bug in one block shows that block as
 * source, and a bug anywhere else shows the whole document as plain prose, each with DL0901.
 * Errors thrown by the host's own Markdown engine are passed on unchanged.
 */
export function compile(source: string, host: MarkdownHost, options: CompileOptions = {}): CompileResult {
  const ids = makeIds(options.idPrefix); // throws RangeError for an invalid prefix (a caller bug, not a document problem)
  let doc: DialectDocument;
  try {
    doc = parse(source, options);
  } catch {
    return lastResort(source, host, options);
  }
  return compileDocument(source, doc, host, ids, options.diagramStyle);
}

function compileDocument(
  source: string,
  doc: DialectDocument,
  host: MarkdownHost,
  ids: Ids,
  defaultStyle: DiagramStyle | undefined,
): CompileResult {
  const internal: Diagnostic[] = [];
  let links: LinkResult;
  try {
    links = link(doc);
  } catch {
    internal.push(internalError(START, 'the document is shown without page links'));
    links = { pages: [], nodeTargets: {}, animationTargets: {}, timelines: {}, diagnostics: [] };
  }
  const animationNumbers = new Map<string, number>();
  const diagramStart = new Map<string, Map<string, string>>();
  const ctx: RenderContext = {
    links,
    pages: new Map(links.pages.map((p) => [p.pageId, p])),
    animationNumbers,
    ids,
    notUnderstood: droppedLines(source, doc.blocks, [...doc.diagnostics, ...links.diagnostics]),
    diagramStart,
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
        if (block.type === 'animation') {
          animationNumbers.set(block.id, animationNumbers.size + 1);
          // The first animation bound to a diagram gives its static start state (FR-56).
          const target = links.animationTargets[block.id];
          if (target !== undefined && !diagramStart.has(target)) {
            diagramStart.set(target, new Map(Object.entries(startState(block.start))));
          }
        }
        pieces.push({ kind: 'block', block });
        prose.push('');
      }
    }
  };
  walk(doc.blocks, 0);

  const rendered = renderProse(prose, host, source);
  const fallback = rendered.fallback;
  // The host's tables, made accessible and CSP-safe (FR-40).
  const chunks = rendered.chunks.map(enhanceTables);
  if (fallback) {
    internal.push(
      diagnostic(
        'DL0902',
        'the Markdown was rendered in pieces; links to reference definitions in other pieces may not resolve',
        START,
        {
          suggestion: 'check for an unclosed HTML comment or a Markdown plugin that rewrites paragraphs',
        },
      ),
    );
  }
  const closers = new Map<string, string>();
  let html = chunks[0] ?? '';
  pieces.forEach((piece, k) => {
    html += guardedPiece(piece, ctx, source, closers, internal) + (chunks[k + 1] ?? '');
  });

  // A theme forced in front matter (FR-05, D-034) and a diagram style other than the default
  // (D-120) scope to the document: a wrapper carries them, so the output stays a fragment that
  // embeds anywhere. Without either, nothing is added. Front matter wins over the option.
  const classes: string[] = [];
  const theme = doc.frontMatter.theme;
  if (theme !== undefined) classes.push('dl-theme', `dl-theme-${theme}`);
  const style = doc.frontMatter.diagramStyle ?? defaultStyle ?? 'classic';
  if (DIAGRAM_STYLES.includes(style) && style !== 'classic') classes.push(`dl-style-${style}`);
  if (classes.length > 0) html = `<div class="${classes.join(' ')}">\n${html}</div>\n`;

  return {
    html,
    diagnostics: sortDiagnostics([...doc.diagnostics, ...links.diagnostics, ...internal]),
    document: doc,
    links,
    proseFallback: fallback,
  };
}

const START = { start: { line: 1, column: 1, offset: 0 }, end: { line: 1, column: 1, offset: 0 } };

function internalError(span: Diagnostic['span'], suggestion: string): Diagnostic {
  return diagnostic('DL0901', 'internal error while processing this block; please report it', span, {
    suggestion,
  });
}

/**
 * Renders one piece; a bug becomes that block's source (DL0901). A page's closing tags are
 * remembered when it opens, so the output stays balanced whatever happens inside.
 */
function guardedPiece(
  piece: Piece,
  ctx: RenderContext,
  source: string,
  closers: Map<string, string>,
  internal: Diagnostic[],
): string {
  if (piece.kind === 'close') return closers.get(piece.page.id) ?? '</section>\n';
  try {
    if (piece.kind === 'open') {
      closers.set(piece.page.id, pageClose(piece.page, ctx));
      return pageOpen(piece.page, piece.depth, ctx);
    }
    return renderPiece(piece, ctx, source);
  } catch {
    const span = piece.kind === 'open' ? piece.page.span : piece.block.span;
    internal.push(internalError(span, 'the block is shown as its source text'));
    if (piece.kind === 'open') {
      closers.set(piece.page.id, '</section>\n');
      return '<section class="dl-page">\n';
    }
    const language = piece.block.type === 'source-fallback' ? piece.block.language : piece.block.type;
    return renderSource(source.slice(span.start.offset, span.end.offset), language, ctx.ids);
  }
}

/** Whole document as prose, when even parsing failed. */
function lastResort(source: string, host: MarkdownHost, options: CompileOptions): CompileResult {
  const span = { start: START.start, end: { line: 1, column: 1, offset: source.length } };
  const diagnostics = [internalError(START, 'the whole document is shown as plain Markdown')];
  const document: DialectDocument = {
    ...(options.file !== undefined ? { file: options.file } : {}),
    frontMatter: {},
    blocks: [{ type: 'markdown', source, span }],
    diagnostics,
  };
  return {
    html: enhanceTables(renderChunk(source, host)),
    diagnostics,
    document,
    links: { pages: [], nodeTargets: {}, animationTargets: {}, timelines: {}, diagnostics: [] },
    proseFallback: true,
  };
}

function renderPiece(
  piece: Exclude<Piece, { kind: 'open' | 'close' }>,
  ctx: RenderContext,
  source: string,
): string {
  const block = piece.block;
  switch (block.type) {
    case 'tree':
      return renderTree(block, ctx);
    case 'diagram':
      return renderDiagram(block, ctx);
    case 'animation': {
      const target = ctx.links.animationTargets[block.id];
      // DL0502: an animation without a diagram is shown as its source text.
      return target === undefined
        ? renderSource(
            source.slice(block.span.start.offset, block.span.end.offset),
            'animation',
            ctx.ids,
            block.id,
          )
        : renderAnimation(block, target, ctx);
    }
    case 'source-fallback':
      return renderFallback(block, ctx.ids);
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
  // The token avoids the source. An author can still spell it with entities (`d&#108;…`), so if
  // the split fails, retry once with a token that also avoids the first rendered output: that
  // output contains every spelling the author wrote, whatever its length (A1-07).
  let avoid = source.toLowerCase();
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = placeholderToken(avoid);
    const joined = prose.map((chunk, k) => (k === 0 ? chunk : `\n\n${token}${k - 1}\n\n${chunk}`)).join('');
    const html = host.renderBlocks(joined);
    const chunks = splitAt(html, token, prose.length - 1);
    if (chunks) return { chunks, fallback: false };
    avoid += `\n${html.toLowerCase()}`;
  }
  return renderEach(prose, host);
}

/** Splits at exactly `count` placeholders numbered 0, 1, …, in order; undefined otherwise. */
function splitAt(html: string, token: string, count: number): string[] | undefined {
  const marker = new RegExp(`<p(?:\\s[^>]*)?>\\s*${token}(\\d+)\\s*</p>\\n?`, 'gi');
  const chunks: string[] = [];
  let last = 0;
  let expected = 0;
  for (const m of html.matchAll(marker)) {
    if (Number(m[1]) !== expected) return undefined;
    chunks.push(html.slice(last, m.index));
    last = m.index + m[0].length;
    expected++;
  }
  if (expected !== count) return undefined;
  chunks.push(html.slice(last));
  return chunks;
}

/** Diagnostics whose content is left out of a diagram or animation (catalogue: "without that …"). */
const DROPS = new Set(['DL0401', 'DL0402', 'DL0414', 'DL0503', 'DL0511']);

function droppedLines(
  source: string,
  blocks: readonly Block[],
  diagnostics: readonly Diagnostic[],
): Map<string, readonly string[]> {
  const out = new Map<string, readonly string[]>();
  const relevant = diagnostics.filter((d) => DROPS.has(d.code));
  const visit = (list: readonly Block[]): void => {
    for (const block of list) {
      if (block.type === 'page') visit(block.children);
      if (block.type !== 'diagram' && block.type !== 'animation') continue;
      const { start, end } = block.span;
      const lines = new Map<number, string>();
      for (const d of relevant) {
        const at = d.span.start.offset;
        if (at < start.offset || at >= end.offset || lines.has(d.span.start.line)) continue;
        const from = source.lastIndexOf('\n', at - 1) + 1;
        const to = source.indexOf('\n', at);
        lines.set(d.span.start.line, source.slice(from, to < 0 ? source.length : to).trim());
      }
      if (lines.size)
        out.set(
          block.id,
          [...lines.entries()].sort((a, b) => a[0] - b[0]).map(([, l]) => l),
        );
    }
  };
  visit(blocks);
  return out;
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
