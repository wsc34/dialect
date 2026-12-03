/**
 * Plain text of a one-line inline Markdown title (grammar §3.2, AS-5).
 *
 * The core may not depend on a Markdown library (ADR 001, ADR 006), but titles need a plain-text
 * form for matching keys, ARIA names and slugs. The reference host is markdown-it (ADR 005), so
 * this reader follows markdown-it's inline rules where they decide which characters are text:
 *  - backslash escapes, code spans, autolinks, raw HTML tags (kept literally);
 *  - links and images: inline form, and reference forms only for labels the caller knows;
 *    link labels are found by bracket balancing, as markdown-it does;
 *  - emphasis (`*`, `_`, CommonMark delimiter rules) and `~~` strikethrough.
 * Entities: numeric ones and the five XML entities are decoded; others stay literal.
 *
 * It is checked differentially against markdown-it (test/inline.differential.test.ts).
 */

interface InlineText {
  /** Plain text: markup removed, link text and image alt kept. */
  readonly text: string;
  /** Number of links and images whose target is dropped when the title is shown (DL0305). */
  readonly links: number;
}

interface Delim {
  kind: 'delim';
  char: string;
  count: number;
  readonly orig: number;
  open: boolean;
  close: boolean;
  /** Source index of the run: delimiters from one run never pair with each other. */
  readonly run: number;
}
type Item = { kind: 'text'; text: string } | Delim | { kind: 'link'; text: string };

const PUNCT = /[\p{P}\p{S}]/u;
const WS = /\s/u;
const ASCII_PUNCT = /[!-/:-@[-`{-~]/;
const AUTOLINK = /^<([A-Za-z][A-Za-z0-9+.-]{1,31}:[^\s<>]*)>/;
const EMAIL =
  /^<([\w.!#$%&'*+/=?^`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*)>/;
const HTML_TAG =
  /^(?:<[A-Za-z][A-Za-z0-9-]*(?:\s+[A-Za-z_:][\w.:-]*(?:\s*=\s*(?:[^\s"'=<>`]+|'[^']*'|"[^"]*"))?)*\s*\/?>|<\/[A-Za-z][A-Za-z0-9-]*\s*>|<!---->|<!--(?:-?[^>-])(?:-?[^-])*-->|<\?[\s\S]*?\?>|<![A-Za-z][^>]*>|<!\[CDATA\[[\s\S]*?\]\]>)/;
const ENTITY = /^&(#\d{1,7}|#[xX][0-9a-fA-F]{1,6}|[A-Za-z][A-Za-z0-9]{1,31});/;
const MAX_NESTING = 32;
const NAMED: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

export function inlineText(source: string, references: ReadonlySet<string> = new Set()): InlineText {
  const parser = new Parser(source, references);
  const items = parser.parse(0, source.length);
  return { text: flatten(items), links: parser.links };
}

/** Reference label matching (CommonMark: case-fold, collapse whitespace). */
function normalizeLabel(label: string): string {
  return label.trim().replace(/\s+/g, ' ').toLowerCase().toUpperCase();
}

interface LinkMatch {
  readonly labelStart: number;
  readonly labelEnd: number;
  readonly end: number;
}

class Parser {
  links = 0;
  /** Link or image found at a position (`null`: none), so label scanning stays linear. */
  private readonly memo = new Map<string, LinkMatch | null>();

  constructor(
    private readonly src: string,
    private readonly references: ReadonlySet<string>,
    /** Current bracket nesting, shared with nested image parsers: bounded so recursion stays shallow. */
    private depth = 0,
  ) {}

  parse(from: number, to: number): Item[] {
    const { src } = this;
    const items: Item[] = [];
    const push = (text: string): void => {
      const last = items.at(-1);
      if (last?.kind === 'text') last.text += text;
      else items.push({ kind: 'text', text });
    };
    let i = from;
    while (i < to) {
      const ch = src[i] as string;
      const rest = src.slice(i, to);
      if (ch === '\\' && i + 1 < to && ASCII_PUNCT.test(src[i + 1] as string)) {
        push(src[i + 1] as string);
        i += 2;
      } else if (ch === '`') {
        const run = (/^`+/.exec(rest) as RegExpExecArray)[0];
        const close = findBacktickRun(src, i + run.length, to, run.length);
        if (close < 0) {
          push(run);
          i += run.length;
        } else {
          let code = src.slice(i + run.length, close);
          if (code.length > 2 && code.startsWith(' ') && code.endsWith(' ') && code.trim() !== '') {
            code = code.slice(1, -1);
          }
          push(code);
          i = close + run.length;
        }
      } else if (ch === '<' && (AUTOLINK.test(rest) || EMAIL.test(rest))) {
        const m = (AUTOLINK.exec(rest) ?? EMAIL.exec(rest)) as RegExpExecArray;
        items.push({ kind: 'link', text: m[1] ?? '' });
        this.links++;
        i += m[0].length;
      } else if (ch === '<' && HTML_TAG.test(rest)) {
        const tag = (HTML_TAG.exec(rest) as RegExpExecArray)[0];
        push(tag);
        i += tag.length;
      } else if (ch === '&' && ENTITY.test(rest)) {
        const entity = (ENTITY.exec(rest) as RegExpExecArray)[1] as string;
        push(decodeEntity(entity) ?? `&${entity};`);
        i += entity.length + 2;
      } else if ((ch === '[' || (ch === '!' && src[i + 1] === '[')) && this.link(i, to)) {
        const image = ch === '!';
        const m = this.link(i, to) as LinkMatch;
        // markdown-it parses link text in place and image alt text as a separate string.
        const children = image
          ? new Parser(src.slice(m.labelStart, m.labelEnd), this.references, this.depth + 1).parseAll(this)
          : this.parse(m.labelStart, m.labelEnd);
        items.push({ kind: 'link', text: flatten(children) });
        this.links++;
        i = m.end;
      } else if (ch === '*' || ch === '_' || ch === '~') {
        let n = 1;
        while (i + n < to && src[i + n] === ch) n++;
        // markdown-it compares UTF-16 code units at the run's edges.
        const before = i > 0 ? (src[i - 1] as string) : ' ';
        const after = i + n < to ? (src[i + n] as string) : ' ';
        const left = !WS.test(after) && (!PUNCT.test(after) || WS.test(before) || PUNCT.test(before));
        const right = !WS.test(before) && (!PUNCT.test(before) || WS.test(after) || PUNCT.test(after));
        const open = ch === '_' ? left && (!right || PUNCT.test(before)) : left;
        const close = ch === '_' ? right && (!left || PUNCT.test(after)) : right;
        if (ch === '~') {
          // markdown-it strikethrough: an odd run keeps one literal `~`; the rest pairs up as `~~`.
          if (n % 2) push('~');
          for (let k = 0; k < n >> 1; k++)
            items.push({ kind: 'delim', char: ch, count: 2, orig: 2, open, close, run: i });
        } else {
          items.push({ kind: 'delim', char: ch, count: n, orig: n, open, close, run: i });
        }
        i += n;
      } else {
        push(ch);
        i++;
      }
    }
    processEmphasis(items);
    return items;
  }

  /** Parses the whole string, adding its link count to `outer`. */
  private parseAll(outer: Parser): Item[] {
    const items = this.parse(0, this.src.length);
    outer.links += this.links;
    return items;
  }

  /** A link (`[`) or image (`![`) starting at `at` and ending by `to`, or null. */
  private link(at: number, to: number): LinkMatch | null {
    const key = `${at}:${to}`;
    const cached = this.memo.get(key);
    if (cached !== undefined) return cached;
    this.memo.set(key, null); // guards against re-entry while scanning
    // Like markdown-it's maxNesting: deeper brackets are plain text, so hostile input cannot overflow the stack.
    if (this.depth >= MAX_NESTING) return null;
    this.depth++;
    const image = this.src[at] === '!';
    const labelStart = at + (image ? 2 : 1);
    const labelEnd = this.labelEnd(labelStart, to, !image);
    let result: LinkMatch | null = null;
    if (labelEnd >= 0) {
      const end = this.linkTail(labelEnd + 1, to, this.src.slice(labelStart, labelEnd));
      if (end >= 0) result = { labelStart, labelEnd, end };
    }
    this.depth--;
    this.memo.set(key, result);
    return result;
  }

  /** markdown-it's parseLinkLabel: balances brackets, skipping whole tokens; links may not nest. */
  private labelEnd(start: number, to: number, disableNested: boolean): number {
    let level = 1;
    let p = start;
    while (p < to) {
      const ch = this.src[p];
      if (ch === ']' && --level === 0) return p;
      const prev = p;
      p = this.skipToken(p, to);
      if (ch === '[') {
        if (p === prev + 1) level++;
        else if (disableNested) return -1;
      }
    }
    return -1;
  }

  /** Position after the inline token starting at `p` (at least one character). */
  private skipToken(p: number, to: number): number {
    const { src } = this;
    const ch = src[p];
    const rest = src.slice(p, to);
    if (ch === '\\') return p + 1 < to && ASCII_PUNCT.test(src[p + 1] as string) ? p + 2 : p + 1;
    if (ch === '`') {
      const run = (/^`+/.exec(rest) as RegExpExecArray)[0].length;
      const close = findBacktickRun(src, p + run, to, run);
      return close < 0 ? p + run : close + run;
    }
    if (ch === '<') {
      const m = AUTOLINK.exec(rest) ?? EMAIL.exec(rest) ?? HTML_TAG.exec(rest);
      return m ? p + m[0].length : p + 1;
    }
    if (ch === '&') {
      const m = ENTITY.exec(rest);
      return m ? p + m[0].length : p + 1;
    }
    if (ch === '[' || (ch === '!' && src[p + 1] === '[')) return this.link(p, to)?.end ?? p + 1;
    if (ch === '*' || ch === '_' || ch === '~') {
      let n = 1;
      while (p + n < to && src[p + n] === ch) n++;
      return p + n;
    }
    return p + 1;
  }

  /** After `]`: an inline destination `( … )`, or a reference whose label is known. */
  private linkTail(from: number, to: number, text: string): number {
    const { src } = this;
    if (src[from] === '(') {
      const end = inlineDestination(src, from + 1, to);
      if (end >= 0) return end;
    }
    const known = (label: string): boolean => this.references.has(normalizeLabel(label));
    if (src[from] === '[') {
      const close = this.labelEnd(from + 1, to, true);
      if (close >= 0) {
        const label = src.slice(from + 1, close);
        return known(label.trim() === '' ? text : label) ? close + 1 : -1;
      }
    }
    return known(text) ? from : -1;
  }
}

function findBacktickRun(source: string, from: number, to: number, length: number): number {
  let i = from;
  while (i < to) {
    if (source[i] !== '`') {
      i++;
      continue;
    }
    let n = 0;
    while (i + n < to && source[i + n] === '`') n++;
    if (n === length) return i;
    i += n;
  }
  return -1;
}

/** markdown-it's inline link tail after `(`: destination, optional title, `)`. */
function inlineDestination(source: string, from: number, to: number): number {
  let i = skipSpace(source, from, to);
  if (source[i] === '<') {
    let j = i + 1;
    let ok = false;
    while (j < to) {
      const c = source[j];
      if (c === '\n' || c === '<') break;
      if (c === '>') {
        ok = true;
        j++;
        break;
      }
      j += c === '\\' && j + 1 < to ? 2 : 1;
    }
    if (ok) i = j;
  } else {
    let depth = 0;
    let j = i;
    while (j < to) {
      const c = source[j] as string;
      const code = c.charCodeAt(0);
      if (code <= 0x20 || code === 0x7f) break; // space or control character
      if (c === '\\' && j + 1 < to && ASCII_PUNCT.test(source[j + 1] as string)) {
        j += 2;
        continue;
      }
      if (c === '(') {
        if (++depth > 32) break;
      } else if (c === ')') {
        if (depth === 0) break;
        depth--;
      }
      j++;
    }
    if (j > i && depth === 0) i = j;
  }
  const afterDest = i;
  i = skipSpace(source, i, to);
  const marker = source[i];
  if (i > afterDest && i < to && (marker === '"' || marker === "'" || marker === '(')) {
    const closer = marker === '(' ? ')' : marker;
    let j = i + 1;
    let ok = false;
    while (j < to) {
      const c = source[j];
      if (c === closer) {
        ok = true;
        break;
      }
      if (marker === '(' && c === '(') break;
      j += c === '\\' && j + 1 < to ? 2 : 1;
    }
    if (ok) i = skipSpace(source, j + 1, to);
  }
  return i < to && source[i] === ')' ? i + 1 : -1;
}

function skipSpace(source: string, i: number, to: number): number {
  while (i < to && (source[i] === ' ' || source[i] === '\t' || source[i] === '\n')) i++;
  return i;
}

/**
 * CommonMark "process emphasis": removes the delimiter characters that form emphasis.
 *
 * Keeps a stack of potential openers and, per kind of closer, the stack height below which no
 * opener can match ("openers bottom"), so hostile runs such as `*a_` × 40 000 stay near-linear
 * (A1-05). Openers between a matched pair can never match again, so they leave the stack.
 */
function processEmphasis(items: Item[]): void {
  const stack: Delim[] = [];
  const bottom = new Map<string, number>();
  for (const closer of items) {
    if (closer.kind !== 'delim') continue;
    if (closer.close) {
      const key = `${closer.char}${closer.open ? 1 : 0}${closer.orig % 3}`;
      while (closer.count > 0) {
        const floor = Math.min(bottom.get(key) ?? 0, stack.length);
        let o = stack.length - 1;
        for (; o >= floor; o--) {
          const it = stack[o] as Delim;
          if (it.char !== closer.char || it.run === closer.run) continue;
          if (
            closer.char !== '~' &&
            (it.close || closer.open) &&
            (it.orig + closer.orig) % 3 === 0 &&
            (it.orig % 3 !== 0 || closer.orig % 3 !== 0)
          ) {
            continue;
          }
          break;
        }
        if (o < floor) {
          // Nothing below can match this kind of closer, except openers of its own run (which
          // sit on top) for closers of another run.
          let b = stack.length;
          while (b > 0 && (stack[b - 1] as Delim).run === closer.run) b--;
          bottom.set(key, b);
          break;
        }
        const found = stack[o] as Delim;
        const use = closer.char === '~' ? 2 : found.count >= 2 && closer.count >= 2 ? 2 : 1;
        found.count -= use;
        closer.count -= use;
        for (let k = o + 1; k < stack.length; k++) {
          const between = stack[k] as Delim;
          between.open = false;
          between.close = false;
        }
        stack.length = found.count > 0 ? o + 1 : o;
        // Positions at or above the new top will hold new openers, which every kind of closer
        // may try again (found by the differential test: `.*(a**,***&lt;**`).
        for (const [k, v] of bottom) if (v > stack.length) bottom.set(k, stack.length);
      }
      if (closer.count === 0) continue;
    }
    if (closer.open && closer.count > 0) stack.push(closer);
  }
}

function flatten(items: readonly Item[]): string {
  return items.map((it) => (it.kind === 'delim' ? it.char.repeat(it.count) : it.text)).join('');
}

function decodeEntity(entity: string): string | undefined {
  if (entity.startsWith('#')) {
    const hex = entity[1] === 'x' || entity[1] === 'X';
    const code = parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
    if (code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return '�';
    return String.fromCodePoint(code);
  }
  return NAMED[entity];
}
