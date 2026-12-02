/**
 * Animation parser (WBS 2.2.5, grammar-animation.md, FR-60, FR-72).
 *
 * Reads `start:` lines, numbered steps, indented continuation lines and the items in them.
 * Checks that need the diagram (unknown elements DL0503, `for=` DL0502, routes DL06xx) belong
 * to the link pass (WBS 2.3.3) and the router. Never throws; a broken item or line is dropped
 * and the rest plays (FR-18).
 */
import type {
  AnimationBlock,
  Assignment,
  Diagnostic,
  LabelValue,
  Name,
  SourceSpan,
  Step,
  StepItem,
} from '../ast.js';
import { durationValue, idValue, readAttributes, textValue } from '../attributes.js';
import { diagnostic } from '../diagnostics.js';
import type { ContentLine, FenceNode } from '../scan.js';
import { Cursor, lex, spanOn, type Token } from './lexer.js';

/** Defaults (D-027). */
export const DEFAULT_DURATION_MS = 900;
export const DEFAULT_HOLD_MS = 300;

export const animationAttributes = {
  for: idValue,
  name: textValue,
  duration: durationValue(100, 10_000),
  hold: durationValue(0, 5_000),
} as const;

const START = /^[ \t]*start[ \t]*:/i;
const STEP = /^(\d{1,9})[ \t]*:/;
const VIA = new Set(['via']);
const ACTIONS = new Set(['set', 'clear', 'highlight', 'caption']);

/** Thrown inside item parsing only; caught per item and turned into DL0511. */
class NotUnderstood {
  constructor(
    readonly expected: string,
    readonly token: Token | undefined,
  ) {}
}

interface StepBuilder {
  readonly number: number;
  readonly items: StepItem[];
  /** Items written, including ones dropped for errors (DL0508 is for steps with none). */
  written: number;
  captions: number;
  readonly first: ContentLine;
  last: ContentLine;
}

export interface AnimationResult {
  readonly block: AnimationBlock;
  readonly diagnostics: readonly Diagnostic[];
}

export function parseAnimation(fence: FenceNode, index: number): AnimationResult {
  const attrs = readAttributes(fence.attributes, fence.attributesSpan, 'animation', animationAttributes);
  const diagnostics: Diagnostic[] = [...attrs.diagnostics];
  if (attrs.values.for === undefined) {
    diagnostics.push(
      diagnostic('DL0501', 'animation has no `for=`', fence.openSpan, {
        suggestion: 'name the diagram it plays on, e.g. ```animation for=cpu (and give the diagram id=cpu)',
      }),
    );
  }

  const start: Assignment[] = [];
  const steps: StepBuilder[] = [];
  let expected = 1;

  const notUnderstood = (line: ContentLine, message: string, from: number, to: number): void => {
    diagnostics.push(diagnostic('DL0511', message, spanOn(line, from, Math.max(to, from + 1))));
  };

  /** Parses `items` from the cursor into `step`, separated by `;`. */
  const readItems = (cursor: Cursor, step: StepBuilder): void => {
    while (!cursor.done) {
      if (cursor.accept(';')) continue;
      step.written++;
      const first = cursor.peek() as Token;
      try {
        const item = readItem(cursor, diagnostics);
        if (item.kind === 'caption' && step.captions++ > 0) {
          diagnostics.push(
            diagnostic('DL0507', `step ${step.number} has more than one caption; using the first`, item.span),
          );
        } else {
          step.items.push(item);
        }
        if (!cursor.done && !cursor.accept(';')) throw new NotUnderstood('`;` between items', cursor.peek());
      } catch (error) {
        if (!(error instanceof NotUnderstood)) throw error;
        const at = error.token ?? first;
        notUnderstood(
          cursor.line,
          `not understood: expected ${error.expected}`,
          error.token ? at.from : cursor.line.text.trimEnd().length,
          error.token ? at.to : cursor.line.text.trimEnd().length + 1,
        );
        // Skip to the next item.
        while (!cursor.done && !(cursor.peek()?.kind === 'punct' && cursor.peek()?.text === ';'))
          cursor.next();
      }
    }
  };

  for (const line of fence.lines) {
    const tokens = lex(line.text, { braces: true });
    if (tokens.length === 0) continue;
    const cursor = new Cursor(line, tokens);
    const lexError = tokens.find((t) => t.kind === 'error');

    if (START.test(line.text)) {
      cursor.next(); // start
      cursor.next(); // :
      if (steps.length > 0) {
        diagnostics.push(
          diagnostic(
            'DL0509',
            '`start:` after a step; applied to the start state',
            spanOn(line, 0, line.text.trimEnd().length),
            {
              suggestion: 'move it above step 1',
            },
          ),
        );
      }
      if (lexError) {
        notUnderstood(line, `not understood: ${lexError.text}`, lexError.from, lexError.to);
        continue;
      }
      while (!cursor.done) {
        try {
          start.push(readAssignment(cursor, diagnostics));
          if (!cursor.done && !cursor.accept(','))
            throw new NotUnderstood('`,` between start values', cursor.peek());
        } catch (error) {
          if (!(error instanceof NotUnderstood)) throw error;
          const t = error.token;
          notUnderstood(
            line,
            `not understood: expected ${error.expected}`,
            t?.from ?? line.text.length,
            t?.to ?? line.text.length + 1,
          );
          while (!cursor.done && !(cursor.peek()?.kind === 'punct' && cursor.peek()?.text === ','))
            cursor.next();
          cursor.accept(',');
        }
      }
      continue;
    }

    const stepMatch = STEP.exec(line.text);
    if (stepMatch) {
      const number = Number(stepMatch[1]);
      cursor.next(); // number
      cursor.next(); // :
      const numberSpan = spanOn(line, 0, (stepMatch[1] as string).length);
      if (number > expected) {
        const missing =
          number - 1 === expected
            ? `step ${expected} is missing`
            : `steps ${expected} to ${number - 1} are missing`;
        diagnostics.push(
          diagnostic('DL0505', missing, numberSpan, { suggestion: 'steps still run in the order written' }),
        );
      } else if (number < expected) {
        diagnostics.push(
          diagnostic('DL0506', `step ${number} is out of order or repeated`, numberSpan, {
            suggestion: 'steps run in the order written; renumber them 1, 2, 3 …',
          }),
        );
      }
      expected = Math.max(expected, number + 1);
      const step: StepBuilder = { number, items: [], written: 0, captions: 0, first: line, last: line };
      steps.push(step);
      if (lexError) notUnderstood(line, `not understood: ${lexError.text}`, lexError.from, lexError.to);
      else readItems(cursor, step);
      continue;
    }

    if (/^[ \t]/.test(line.text)) {
      let step = steps.at(-1);
      if (!step) {
        diagnostics.push(
          diagnostic(
            'DL0512',
            'continuation line before any step; treated as step 1',
            spanOn(line, 0, line.text.trimEnd().length),
            {
              suggestion: 'start the first step with `1:`',
            },
          ),
        );
        step = { number: 1, items: [], written: 0, captions: 0, first: line, last: line };
        steps.push(step);
        expected = 2;
      }
      step.last = line;
      if (lexError) notUnderstood(line, `not understood: ${lexError.text}`, lexError.from, lexError.to);
      else readItems(cursor, step);
      continue;
    }

    notUnderstood(
      line,
      'line not understood: expected `start:`, a step such as `1: PC -> MAR`, or an indented continuation',
      0,
      line.text.trimEnd().length,
    );
  }

  const built: Step[] = steps.map((s) => {
    if (s.written === 0) {
      diagnostics.push(
        diagnostic(
          'DL0508',
          `step ${s.number} is empty; it pauses for one step`,
          spanOn(s.first, 0, s.first.text.trimEnd().length),
        ),
      );
    }
    return {
      number: s.number,
      items: s.items,
      span: {
        start: spanOn(s.first, 0, 0).start,
        end: spanOn(s.last, s.last.text.trimEnd().length, s.last.text.trimEnd().length).end,
      },
    };
  });

  return {
    block: {
      type: 'animation',
      id: `animation${index}`,
      ...(attrs.values.for !== undefined ? { target: attrs.values.for } : {}),
      ...(attrs.values.name !== undefined ? { name: attrs.values.name } : {}),
      durationMs: attrs.values.duration ?? DEFAULT_DURATION_MS,
      holdMs: attrs.values.hold ?? DEFAULT_HOLD_MS,
      start,
      steps: built,
      span: fence.span,
    },
    diagnostics,
  };
}

function readItem(cursor: Cursor, diagnostics: Diagnostic[]): StepItem {
  const first = cursor.peek() as Token;
  const keyword = first.kind === 'word' ? first.text.toLowerCase() : '';
  // An item with an arrow is a movement, even if an element is called `set` or `clear`.
  if (ACTIONS.has(keyword) && !restHasArrow(cursor)) {
    cursor.next();
    switch (keyword) {
      case 'set': {
        const assignment = readAssignment(cursor, diagnostics);
        return { kind: 'set', assignment, span: join(spanOf(cursor, first), assignment.span) };
      }
      case 'clear':
      case 'highlight': {
        const target = readName(cursor, 'an element name');
        return { kind: keyword, target, span: join(spanOf(cursor, first), target.span) };
      }
      default: {
        const text = cursor.peek();
        if (text?.kind !== 'string')
          throw new NotUnderstood('the caption in quotes, e.g. `caption "Fetch"`', text);
        cursor.next();
        return { kind: 'caption', text: text.text, span: cursor.span(first.from, text.to) };
      }
    }
  }

  let what: LabelValue | undefined;
  if (first.kind === 'string' && cursor.peek(1)?.kind === 'punct' && cursor.peek(1)?.text === ':') {
    cursor.next();
    cursor.next();
    what = { kind: 'label', text: first.text, span: cursor.span(first.from, first.to) };
  }
  const a = readEndpoint(cursor, diagnostics);
  // Peek before consuming, so recovery can still find the `;` that ends a broken item.
  const arrow = cursor.peek();
  if (arrow?.kind !== 'arrow' || arrow.text === '<->') {
    throw new NotUnderstood('`->` (transfer) or `~>` (signal)', arrow);
  }
  cursor.next();
  const b = readEndpoint(cursor, diagnostics);
  const via: Name[] = [];
  const viaWord = cursor.peek();
  if (viaWord?.kind === 'word' && viaWord.text.toLowerCase() === 'via') {
    cursor.next();
    do via.push(readName(cursor, 'an element name after `via`'));
    while (cursor.accept(','));
  }
  const end = via.at(-1)?.span ?? b.span;
  const span = join(cursor.span(first.from, first.to), end);
  const reversed = arrow.text === '<-';
  if (reversed) {
    diagnostics.push(
      diagnostic('DL0504', `write transfers left to right; read as \`${b.text} -> ${a.text}\``, span, {
        suggestion: `write \`${b.text} -> ${a.text}\``,
      }),
    );
  }
  return {
    kind: arrow.text === '~>' ? 'signal' : 'transfer',
    ...(what ? { what } : {}),
    from: reversed ? b : a,
    to: reversed ? a : b,
    via,
    span,
  };
}

function readAssignment(cursor: Cursor, diagnostics: Diagnostic[]): Assignment {
  const target = readName(cursor, 'an element name');
  const equals = cursor.accept('=');
  if (!equals) throw new NotUnderstood('`=` and a value', cursor.peek());
  const value = readValue(cursor, diagnostics);
  return { target, value, span: join(target.span, value.span) };
}

/** A quoted string, a bare value (raw text up to whitespace or `; , " { }`), or `{ … }` (DL0510). */
function readValue(cursor: Cursor, diagnostics: Diagnostic[]): LabelValue {
  const t = cursor.peek();
  if (!t) throw new NotUnderstood('a value', undefined);
  if (t.kind === 'string') {
    cursor.next();
    return { kind: 'label', text: t.text, span: cursor.span(t.from, t.to) };
  }
  const text = cursor.line.text;
  if (t.kind === 'punct' && t.text === '{') {
    const close = text.indexOf('}', t.to);
    if (close < 0) throw new NotUnderstood('`}` to close the computed value', t);
    while (!cursor.done && (cursor.peek() as Token).from <= close) cursor.next();
    const inner = text.slice(t.to, close).trim();
    const span = cursor.span(t.from, close + 1);
    diagnostics.push(
      diagnostic('DL0510', `computed values are not supported yet; shown as \`${inner}\``, span, {
        suggestion: 'computed values are reserved for a later version',
      }),
    );
    return { kind: 'label', text: inner, reservedExpression: true, span };
  }
  let end = t.from;
  while (end < text.length && !/[\s;,"{}#]/.test(text[end] as string)) end++;
  if (end === t.from) throw new NotUnderstood('a value', t);
  while (!cursor.done && (cursor.peek() as Token).from < end) cursor.next();
  return { kind: 'label', text: text.slice(t.from, end), span: cursor.span(t.from, end) };
}

function readName(cursor: Cursor, expected: string): Name {
  const name = cursor.name(VIA);
  if (!name || name.key === '') throw new NotUnderstood(expected, cursor.peek());
  return name;
}

/** A name with an optional reserved `[index]` (DL0410), as in diagrams. */
function readEndpoint(cursor: Cursor, diagnostics: Diagnostic[]): Name {
  const name = readName(cursor, 'an element name');
  if (!cursor.accept('[')) return name;
  const number = cursor.peek();
  if (number?.kind !== 'word' || !/^\d+$/.test(number.text)) {
    throw new NotUnderstood('`[number]` after the element name', number);
  }
  cursor.next();
  const close = cursor.accept(']');
  if (!close) throw new NotUnderstood('`]` after the number', cursor.peek());
  const span = join(name.span, cursor.span(close.from, close.to));
  diagnostics.push(
    diagnostic('DL0410', `addressed memory is not supported yet; treated as \`${name.text}\``, span),
  );
  return { ...name, index: Number(number.text) };
}

function restHasArrow(cursor: Cursor): boolean {
  for (let k = 0; ; k++) {
    const t = cursor.peek(k);
    if (!t || (t.kind === 'punct' && t.text === ';')) return false;
    if (t.kind === 'arrow') return true;
  }
}

function spanOf(cursor: Cursor, token: Token): SourceSpan {
  return cursor.span(token.from, token.to);
}

function join(a: SourceSpan, b: SourceSpan): SourceSpan {
  return { start: a.start, end: b.end };
}
