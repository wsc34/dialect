/**
 * Document scanner (WBS 2.2.1, ADR 001).
 *
 * Finds Dialect blocks in a Markdown document, with exact source positions:
 *  - ```tree / ```diagram / ```animation fences (backtick or tilde, CommonMark fence rules);
 *  - :::page containers, nested by colon count (D-049);
 *  - front matter at line 1.
 * Everything else is Markdown, which the host renders (ADR 005).
 *
 * Rules (docs/spec/grammar-tree-page.md):
 *  - A fence or directive line may be indented by at most 3 spaces. A line indented 4+ columns
 *    is never Dialect syntax (it is indented code or paragraph text in CommonMark).
 *  - Code fences win: inside any fenced code block, `:::` lines are content.
 *  - Other container directives (e.g. :::note) are tracked so their closers do not close a page,
 *    and are left in the Markdown for the host.
 *  - Blockquotes and list items are not containers for Dialect blocks (only top level and pages).
 *
 * The scan tree covers every line of the source exactly once: concatenating the spans of the
 * top-level nodes reproduces the source (tested).
 */
import type { Diagnostic, SourceSpan } from './ast.js';
import { diagnostic } from './diagnostics.js';
import { charSpan, lineSpan, leadingSpaces, splitLines, type Line } from './source.js';

type DialectLanguage = 'tree' | 'diagram' | 'animation';

/** One line of a fence's content, with the fence's indentation removed. */
export interface ContentLine {
  readonly text: string;
  readonly line: number;
  /** 1-based column of `text[0]` in the source. */
  readonly column: number;
  readonly offset: number;
}

export interface FrontMatterNode {
  readonly kind: 'front-matter';
  /** The lines between the `---` delimiters. */
  readonly lines: readonly ContentLine[];
  readonly span: SourceSpan;
}

interface MarkdownNode {
  readonly kind: 'markdown';
  readonly span: SourceSpan;
}

export interface FenceNode {
  readonly kind: 'fence';
  readonly language: DialectLanguage;
  /** The info string after the language word, trimmed: the attributes (FR-03). */
  readonly attributes: string;
  readonly attributesSpan: SourceSpan;
  readonly lines: readonly ContentLine[];
  /** False when the fence runs to the end of the document (DL0109). */
  readonly closed: boolean;
  readonly openSpan: SourceSpan;
  readonly span: SourceSpan;
}

export interface PageNode {
  readonly kind: 'page';
  readonly fenceLength: number;
  /** The raw title after `page`, trimmed; empty when missing (DL0301 is reported by the page parser). */
  readonly title: string;
  readonly titleSpan: SourceSpan;
  readonly children: readonly ScanNode[];
  /** False when the page was never closed (DL0106). */
  readonly closed: boolean;
  readonly openSpan: SourceSpan;
  readonly span: SourceSpan;
}

export type ScanNode = MarkdownNode | FenceNode | PageNode;

export interface ScanResult {
  readonly frontMatter?: FrontMatterNode;
  readonly children: readonly ScanNode[];
  readonly diagnostics: readonly Diagnostic[];
}

const DIALECT_LANGUAGES: ReadonlySet<string> = new Set(['tree', 'diagram', 'animation']);
// `s` on the patterns that read a line's rest: lines end only at \n and \r (CommonMark), but `.`
// would stop at U+2028/U+2029, and a fence with one in its info string was not seen at all, so
// its content could be read as Dialect syntax although the host shows it as code (WBS 8.2.1).
const FENCE_OPEN = /^( {0,3})(`{3,}|~{3,})(.*)$/s;
const PAGE_OPEN = /^ {0,3}(:{3,})[ \t]*page(?:[ \t]+(.*?))?[ \t]*$/is;
const OTHER_DIRECTIVE_OPEN = /^ {0,3}(:{3,})[ \t]*[A-Za-z][\w-]*/;
const DIRECTIVE_CLOSE = /^ {0,3}(:{3,})[ \t]*$/;
const FRONT_MATTER_OPEN = /^---[ \t]*$/;
const FRONT_MATTER_CLOSE = /^(?:---|\.\.\.)[ \t]*$/;

interface OpenFence {
  readonly char: '`' | '~';
  readonly length: number;
  readonly indent: number;
  readonly openLine: Line;
  /** Present for Dialect fences only; other fences are plain Markdown. */
  readonly dialect?: {
    readonly language: DialectLanguage;
    readonly attributes: string;
    readonly attributesSpan: SourceSpan;
    readonly lines: ContentLine[];
    readonly container: Container;
  };
}

interface Container {
  readonly children: ScanNode[];
  /** First and last line of the Markdown run being collected, if any. */
  run?: { first: Line; last: Line } | undefined;
}

interface PageFrame extends Container {
  readonly kind: 'page';
  readonly length: number;
  readonly openLine: Line;
  readonly title: string;
  readonly titleSpan: SourceSpan;
  readonly parent: Container;
}

interface OtherFrame {
  readonly kind: 'other';
  readonly length: number;
}

type Frame = PageFrame | OtherFrame;

export function scan(source: string): ScanResult {
  const lines = splitLines(source);
  const diagnostics: Diagnostic[] = [];
  const root: Container = { children: [] };
  const stack: Frame[] = [];
  let fence: OpenFence | undefined;
  let frontMatter: FrontMatterNode | undefined;
  let i = 0;

  // Front matter: `---` on line 1, closed by `---` or `...`. Unclosed: plain Markdown (DL0104).
  const first = lines[0];
  if (first && FRONT_MATTER_OPEN.test(first.text)) {
    const close = lines.findIndex((l, k) => k > 0 && FRONT_MATTER_CLOSE.test(l.text));
    if (close > 0) {
      const closeLine = lines[close] as Line;
      frontMatter = {
        kind: 'front-matter',
        lines: lines.slice(1, close).map((l) => contentLine(l, 0)),
        span: lineSpan(first, closeLine),
      };
      i = close + 1;
    } else {
      diagnostics.push(
        diagnostic(
          'DL0104',
          'front matter is never closed with `---`; the line is treated as Markdown',
          charSpan(first, 0, first.text.length),
        ),
      );
    }
  }

  const container = (): Container => {
    for (let k = stack.length - 1; k >= 0; k--) {
      const f = stack[k] as Frame;
      if (f.kind === 'page') return f;
    }
    return root;
  };
  const addMarkdown = (c: Container, line: Line): void => {
    if (c.run) c.run.last = line;
    else c.run = { first: line, last: line };
  };
  const flush = (c: Container): void => {
    if (c.run) c.children.push({ kind: 'markdown', span: lineSpan(c.run.first, c.run.last) });
    c.run = undefined;
  };
  const closePage = (frame: PageFrame, last: Line, closed: boolean): void => {
    flush(frame);
    frame.parent.children.push({
      kind: 'page',
      fenceLength: frame.length,
      title: frame.title,
      titleSpan: frame.titleSpan,
      children: frame.children,
      closed,
      openSpan: lineSpan(frame.openLine, frame.openLine),
      span: lineSpan(frame.openLine, last),
    });
    if (!closed) {
      diagnostics.push(
        diagnostic(
          'DL0106',
          '`:::page` is never closed',
          charSpan(frame.openLine, 0, frame.openLine.text.length),
          { suggestion: `add a line of ${frame.length} colons to close it` },
        ),
      );
    }
  };
  const finishFence = (f: OpenFence, last: Line, closed: boolean): void => {
    if (!closed) {
      diagnostics.push(
        diagnostic(
          'DL0109',
          'code fence is never closed, so it runs to the end of the document',
          charSpan(f.openLine, 0, f.openLine.text.length),
          { suggestion: `add a closing line of ${f.length} ${f.char === '`' ? 'backticks' : 'tildes'}` },
        ),
      );
    }
    const d = f.dialect;
    if (!d) return;
    d.container.children.push({
      kind: 'fence',
      language: d.language,
      attributes: d.attributes,
      attributesSpan: d.attributesSpan,
      lines: d.lines,
      closed,
      openSpan: lineSpan(f.openLine, f.openLine),
      span: lineSpan(f.openLine, last),
    });
  };

  for (; i < lines.length; i++) {
    const line = lines[i] as Line;
    const text = line.text;

    // Inside a code fence, only its closer matters ("code fences win").
    if (fence) {
      if (isFenceClose(text, fence)) {
        if (!fence.dialect) addMarkdown(container(), line);
        finishFence(fence, line, true);
        fence = undefined;
      } else if (fence.dialect) {
        fence.dialect.lines.push(stripIndent(line, fence.indent));
      } else {
        addMarkdown(container(), line);
      }
      continue;
    }

    const open = FENCE_OPEN.exec(text);
    if (open) {
      const [, indentText = '', marker = '', rest = ''] = open;
      const char = marker[0] as '`' | '~';
      if (!(char === '`' && rest.includes('`'))) {
        const info = rest.trim();
        const word = (info.split(/[ \t]/, 1)[0] ?? '').toLowerCase();
        const base = { char, length: marker.length, indent: indentText.length, openLine: line };
        if (DIALECT_LANGUAGES.has(word)) {
          const c = container();
          flush(c);
          const attributes = info.slice(word.length).trim();
          const at = attributes ? text.lastIndexOf(attributes) : text.length;
          fence = {
            ...base,
            dialect: {
              language: word as DialectLanguage,
              attributes,
              attributesSpan: charSpan(line, at, at + attributes.length),
              lines: [],
              container: c,
            },
          };
        } else {
          fence = base;
          addMarkdown(container(), line);
        }
        continue;
      }
    }

    const page = PAGE_OPEN.exec(text);
    if (page) {
      const [, colons = '', rawTitle = ''] = page;
      const parent = container();
      flush(parent);
      const title = rawTitle.trim();
      const at = title ? text.indexOf(title, text.toLowerCase().indexOf('page') + 4) : text.length;
      stack.push({
        kind: 'page',
        length: colons.length,
        openLine: line,
        title,
        titleSpan: charSpan(line, at, at + title.length),
        parent,
        children: [],
      });
      continue;
    }

    const close = DIRECTIVE_CLOSE.exec(text);
    if (close) {
      const length = (close[1] ?? '').length;
      let target = findLast(stack, (f) => f.length === length);
      if (target < 0) {
        target = findLast(stack, (f) => f.length < length);
        if (target >= 0) {
          diagnostics.push(
            diagnostic(
              'DL0108',
              `closing fence has ${length} colons; expected ${(stack[target] as Frame).length}`,
              charSpan(line, 0, text.length),
            ),
          );
        }
      }
      if (target < 0) {
        diagnostics.push(
          diagnostic('DL0107', 'closing fence with nothing to close', charSpan(line, 0, text.length)),
        );
        addMarkdown(container(), line);
        continue;
      }
      // Containers opened inside the target and still open are closed here, unclosed.
      const previous = lines[i - 1] as Line;
      while (stack.length - 1 > target) {
        const inner = stack.pop() as Frame;
        if (inner.kind === 'page') closePage(inner, previous, false);
      }
      const frame = stack.pop() as Frame;
      if (frame.kind === 'page') closePage(frame, line, true);
      else addMarkdown(container(), line);
      continue;
    }

    if (OTHER_DIRECTIVE_OPEN.test(text)) {
      stack.push({ kind: 'other', length: (/:+/.exec(text)?.[0] ?? '').length });
      addMarkdown(container(), line);
      continue;
    }

    addMarkdown(container(), line);
  }

  const last = lines.at(-1);
  if (fence && last) finishFence(fence, last, false);
  while (stack.length > 0) {
    const frame = stack.pop() as Frame;
    if (frame.kind === 'page' && last) closePage(frame, last, false);
  }
  flush(root);
  return { ...(frontMatter ? { frontMatter } : {}), children: root.children, diagnostics };
}

function isFenceClose(text: string, fence: OpenFence): boolean {
  const indent = leadingSpaces(text);
  if (indent > 3) return false;
  let n = indent;
  while (text[n] === fence.char) n++;
  return n - indent >= fence.length && text.slice(n).trim() === '';
}

/**
 * Removes up to `columns` columns of leading whitespace, as CommonMark does for fence content.
 * Tabs advance to the next multiple of 4; a tab that is only partly consumed leaves its remaining
 * columns as spaces (so `text` may then start with spaces that are not in the source).
 */
function stripIndent(line: Line, columns: number): ContentLine {
  const text = line.text;
  let col = 0;
  let i = 0;
  while (i < text.length && col < columns) {
    if (text[i] === ' ') {
      col++;
      i++;
    } else if (text[i] === '\t') {
      const width = 4 - (col % 4);
      if (col + width > columns) {
        const keep = col + width - columns;
        return { ...contentLine(line, i), text: ' '.repeat(keep) + text.slice(i + 1) };
      }
      col += width;
      i++;
    } else break;
  }
  return contentLine(line, i);
}

function contentLine(line: Line, strip: number): ContentLine {
  return {
    text: line.text.slice(strip),
    line: line.number,
    column: strip + 1,
    offset: line.start + strip,
  };
}

function findLast<T>(items: readonly T[], test: (item: T) => boolean): number {
  for (let k = items.length - 1; k >= 0; k--) if (test(items[k] as T)) return k;
  return -1;
}
