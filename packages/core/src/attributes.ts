/**
 * Fence attributes: `key=value` pairs after the language word (WBS 2.2.6, grammar §1).
 *
 *   attribute  = attr-key "=" attr-value
 *   attr-key   = lower { lower | digit | "-" }
 *   attr-value = bare-value | dq-string
 *
 * Unknown keys: DL0101 (ignored). Malformed tokens and invalid values: DL0102 (default used).
 * Repeated keys: DL0103 (first wins).
 */
import type { Diagnostic, SourceSpan } from './ast.js';
import { diagnostic } from './diagnostics.js';

/** How to read one attribute's value. Returning `undefined` means invalid (DL0102). */
export interface AttributeSpec<T> {
  readonly parse: (raw: string) => T | undefined;
  /** Shown in DL0102, e.g. "`all` or a whole number ≥ 1". */
  readonly rule: string;
}

export type Schema = Readonly<Record<string, AttributeSpec<unknown>>>;

export type Parsed<S extends Schema> = {
  -readonly [K in keyof S]?: S[K] extends AttributeSpec<infer T> ? T : never;
};

export interface AttributeResult<S extends Schema> {
  readonly values: Parsed<S>;
  /** Spans of each attribute that was read, for diagnostics raised later (e.g. an unknown `for=` id). */
  readonly spans: Readonly<Partial<Record<keyof S, SourceSpan>>>;
  readonly diagnostics: readonly Diagnostic[];
}

interface Token {
  readonly key?: string;
  readonly value?: string;
  readonly from: number;
  readonly to: number;
  readonly error?: string;
}

const KEY = /^[a-z][a-z0-9-]*/;

/** Splits an attribute string into tokens, never throwing. */
function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < input.length) {
    while (input[i] === ' ' || input[i] === '\t') i++;
    if (i >= input.length) break;
    const from = i;
    const key = KEY.exec(input.slice(i))?.[0];
    if (!key || input[i + key.length] !== '=') {
      while (i < input.length && input[i] !== ' ' && input[i] !== '\t') i++;
      tokens.push({
        from,
        to: i,
        error: `malformed attribute \`${input.slice(from, i)}\`; expected key=value`,
      });
      continue;
    }
    i += key.length + 1;
    if (input[i] === '"') {
      let value = '';
      let closed = false;
      i++;
      while (i < input.length) {
        const ch = input[i] as string;
        if (ch === '\\' && (input[i + 1] === '"' || input[i + 1] === '\\')) {
          value += input[i + 1];
          i += 2;
        } else if (ch === '"') {
          closed = true;
          i++;
          break;
        } else {
          value += ch;
          i++;
        }
      }
      tokens.push(
        closed
          ? { key, value, from, to: i }
          : { key, from, to: i, error: `unterminated quoted value for \`${key}\`` },
      );
    } else {
      const start = i;
      while (i < input.length && input[i] !== ' ' && input[i] !== '\t' && input[i] !== '"') i++;
      if (i === start) {
        while (i < input.length && input[i] !== ' ' && input[i] !== '\t') i++;
        tokens.push({ key, from, to: i, error: `\`${key}\` has no value` });
      } else {
        tokens.push({ key, value: input.slice(start, i), from, to: i });
      }
    }
  }
  return tokens;
}

/**
 * Reads attributes against a schema. `span` is the span of `input` on its (single) source line.
 */
export function readAttributes<S extends Schema>(
  input: string,
  span: SourceSpan,
  language: string,
  schema: S,
): AttributeResult<S> {
  const values: Record<string, unknown> = {};
  const spans: Record<string, SourceSpan> = {};
  const diagnostics: Diagnostic[] = [];
  const seen = new Set<string>();
  const at = (from: number, to: number): SourceSpan => ({
    start: { line: span.start.line, column: span.start.column + from, offset: span.start.offset + from },
    end: { line: span.start.line, column: span.start.column + to, offset: span.start.offset + to },
  });

  for (const t of tokenize(input)) {
    const where = at(t.from, t.to);
    if (t.error !== undefined || t.key === undefined || t.value === undefined) {
      diagnostics.push(diagnostic('DL0102', t.error ?? 'malformed attribute', where));
      continue;
    }
    const spec = Object.hasOwn(schema, t.key) ? schema[t.key] : undefined;
    if (!spec) {
      const known = Object.keys(schema).map((k) => `\`${k}\``);
      diagnostics.push(
        diagnostic('DL0101', `unknown attribute \`${t.key}\` for \`${language}\`; ignored`, where, {
          ...(known.length ? { suggestion: `known attributes: ${known.join(', ')}` } : {}),
        }),
      );
      continue;
    }
    if (seen.has(t.key)) {
      diagnostics.push(diagnostic('DL0103', `attribute \`${t.key}\` given twice; using the first`, where));
      continue;
    }
    seen.add(t.key);
    const parsed = spec.parse(t.value);
    if (parsed === undefined) {
      diagnostics.push(
        diagnostic('DL0102', `invalid value \`${t.value}\` for \`${t.key}\`: ${spec.rule}`, where),
      );
      continue;
    }
    values[t.key] = parsed;
    spans[t.key] = where;
  }
  return { values: values as Parsed<S>, spans: spans as AttributeResult<S>['spans'], diagnostics };
}

// --- Value readers shared by the fence schemas -------------------------------------------

/** A diagram id: a letter, then letters, digits, `_` or `-`. */
export const idValue: AttributeSpec<string> = {
  parse: (raw) => (/^[A-Za-z][\w-]*$/.test(raw) ? raw : undefined),
  rule: 'a letter, then letters, digits, `_` or `-`',
};

/** Any non-empty text. */
export const textValue: AttributeSpec<string> = {
  parse: (raw) => (raw.trim() ? raw : undefined),
  rule: 'non-empty text',
};

/** A duration such as `900ms` or `1.5s`, within [min, max] milliseconds. */
export function durationValue(minMs: number, maxMs: number): AttributeSpec<number> {
  return {
    parse: (raw) => {
      const m = /^(\d+(?:\.\d+)?)(ms|s)$/.exec(raw);
      if (!m) return undefined;
      const ms = Number(m[1]) * (m[2] === 's' ? 1000 : 1);
      return ms >= minMs && ms <= maxMs ? Math.round(ms) : undefined;
    },
    rule: `a duration such as \`900ms\` or \`1.5s\`, from ${minMs} ms to ${maxMs / 1000} s`,
  };
}
