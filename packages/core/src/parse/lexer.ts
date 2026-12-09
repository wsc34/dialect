/**
 * Line lexer shared by the diagram and animation languages (grammar-diagram §1, names).
 *
 *  - Bare words: any run of characters except whitespace and `: , ; " [ ] = #` (and `{ }` when
 *    braces are enabled). `-`, `<`, `>` and `~` are word characters unless they start an arrow.
 *  - Quoted strings: `"…"`, with `\"` and `\\` escapes.
 *  - Arrows: `<->`, `->`, `<-`, `~>`.
 *  - `#` outside quotes starts a comment.
 */
import type { Name, SourceSpan } from '../ast.js';
import type { ContentLine } from '../scan.js';
import { cleanText, textKey } from '../text.js';

/** Characters that break a line in some renderer although CommonMark ends no line at them. */
const LINE_BREAKING = /[\u0085\u2028\u2029]/;

type Arrow = '->' | '<-' | '<->' | '~>';

export type Token =
  | { readonly kind: 'word'; readonly text: string; readonly from: number; readonly to: number }
  | { readonly kind: 'string'; readonly text: string; readonly from: number; readonly to: number }
  | { readonly kind: 'punct'; readonly text: string; readonly from: number; readonly to: number }
  | { readonly kind: 'arrow'; readonly text: Arrow; readonly from: number; readonly to: number }
  | { readonly kind: 'error'; readonly text: string; readonly from: number; readonly to: number };

const ARROWS: readonly Arrow[] = ['<->', '->', '<-', '~>'];
const PUNCT = new Set([':', ',', ';', '[', ']', '=']);

interface LexOptions {
  /** Treat `{` and `}` as punctuation (animation computed values, DL0510). */
  readonly braces?: boolean;
}

const arrowAt = (text: string, i: number): Arrow | undefined => ARROWS.find((a) => text.startsWith(a, i));

export function lex(text: string, options: LexOptions = {}): Token[] {
  const tokens: Token[] = [];
  const isPunct = (c: string): boolean =>
    PUNCT.has(c) || (options.braces === true && (c === '{' || c === '}'));
  let i = 0;
  while (i < text.length) {
    const c = text[i] as string;
    if (c === ' ' || c === '\t') {
      i++;
      continue;
    }
    if (c === '#') break;
    const arrow = arrowAt(text, i);
    if (arrow) {
      tokens.push({ kind: 'arrow', text: arrow, from: i, to: i + arrow.length });
      i += arrow.length;
      continue;
    }
    if (isPunct(c)) {
      tokens.push({ kind: 'punct', text: c, from: i, to: i + 1 });
      i++;
      continue;
    }
    if (c === '"') {
      const from = i;
      let value = '';
      i++;
      let closed = false;
      while (i < text.length) {
        const d = text[i] as string;
        if (d === '\\' && (text[i + 1] === '"' || text[i + 1] === '\\')) {
          value += text[i + 1];
          i += 2;
        } else if (d === '"') {
          closed = true;
          i++;
          break;
        } else {
          // A name is one line of text: a line or paragraph separator becomes a space (WBS 8.2.1;
          // WebKit's renderer crashed drawing one in a token label).
          value += LINE_BREAKING.test(d) ? ' ' : d;
          i++;
        }
      }
      tokens.push(
        closed
          ? { kind: 'string', text: value, from, to: i }
          : { kind: 'error', text: 'unterminated quoted name', from, to: i },
      );
      continue;
    }
    const from = i;
    while (i < text.length) {
      const d = text[i] as string;
      if (d === ' ' || d === '\t' || d === '#' || d === '"' || isPunct(d) || arrowAt(text, i)) break;
      i++;
    }
    tokens.push({ kind: 'word', text: text.slice(from, i), from, to: i });
  }
  return tokens;
}

/** Span of characters [from, to) on a content line. */
export function spanOn(line: ContentLine, from: number, to: number): SourceSpan {
  return {
    start: { line: line.line, column: line.column + from, offset: line.offset + from },
    end: { line: line.line, column: line.column + to, offset: line.offset + to },
  };
}

/**
 * Span for a problem at [from, to) on a line, clamped to the line's text: at least one character
 * wide when the line has any, and never past its end. A missing token at the end of the line
 * points at the line's last character, so the span stays inside the document even without a
 * final newline.
 */
export function problemSpan(line: ContentLine, from: number, to: number): SourceSpan {
  const length = line.text.trimEnd().length;
  let start = Math.max(0, Math.min(from, length));
  let end = Math.max(start, Math.min(to, length));
  if (end === start && length > 0) {
    if (end < length) end++;
    else start--;
  }
  return spanOn(line, start, end);
}

/** A cursor over one line's tokens, with name reading. */
export class Cursor {
  private i = 0;
  constructor(
    readonly line: ContentLine,
    readonly tokens: readonly Token[],
  ) {}

  get done(): boolean {
    return this.i >= this.tokens.length;
  }
  peek(offset = 0): Token | undefined {
    return this.tokens[this.i + offset];
  }
  next(): Token | undefined {
    return this.tokens[this.i++];
  }
  /** Consumes the punctuation `text` if it is next. */
  accept(text: string): Token | undefined {
    const t = this.peek();
    if (t?.kind === 'punct' && t.text === text) return this.next();
    return undefined;
  }
  /** Span from the start of the token at `fromToken` to the end of the last consumed token. */
  span(from: number, to: number): SourceSpan {
    return spanOn(this.line, from, to);
  }

  /**
   * Reads a name: a quoted string, or consecutive bare words (joined by single spaces).
   * `stop` lists lower-case words that end a bare name (e.g. `via`).
   */
  name(stop: ReadonlySet<string> = new Set()): Name | undefined {
    const first = this.peek();
    if (first?.kind === 'string') {
      this.next();
      return this.makeName(first.text, first.from, first.to);
    }
    if (first?.kind !== 'word' || stop.has(first.text.toLowerCase())) return undefined;
    const words: string[] = [];
    let to = first.to;
    for (let t = this.peek(); t?.kind === 'word' && !stop.has(t.text.toLowerCase()); t = this.peek()) {
      words.push(t.text);
      to = t.to;
      this.next();
    }
    return this.makeName(words.join(' '), first.from, to);
  }

  private makeName(text: string, from: number, to: number): Name {
    const display = cleanText(text);
    return { text: display, key: textKey(display), span: spanOn(this.line, from, to) };
  }
}
