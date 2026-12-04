/**
 * The animation state machine (WBS 6.1.1; FR-63, FR-64, FR-72; `grammar-animation.md` §2.2–2.5).
 * Pure and untimed: it applies one step's items to a state and says what happens, but not where
 * tokens go or when (routing is 6.1.2, timing 6.1.3).
 *
 * - Every item reads the state as it was at the start of the step, and every change is written
 *   at the end of travel, so `A -> B; B -> A` swaps (§2.2).
 * - A transfer copies: the destination holds the value, the source keeps it (D-023). Without a
 *   quoted label it carries the source's value; from an empty source it is labelled `?` and
 *   changes nothing (DL0605).
 * - Several transfers into one element in one step: every token arrives, the element holds the
 *   first-listed value (D-024, DL0606). Signals (`~>`) never change state and do not count.
 * - `set` and `clear` win over transfers into the same element (DL0607); between themselves, the
 *   last listed wins. `highlight` marks an element for the step.
 *
 * Values reach the state as display text through `displayText` (values.ts), the only code that
 * knows the value kinds (FR-72). An empty element is absent from the state.
 */
import type {
  Assignment,
  Diagnostic,
  Name,
  Signal,
  StateSnapshot,
  Step,
  StepItem,
  Transfer,
} from '../ast.js';
import { diagnostic } from '../diagnostics.js';
import { displayText } from '../values.js';

/** Shown on a token whose source is empty (DL0605). */
export const EMPTY_TOKEN = '?';

/** One token a step sends, before routing: what it carries, from where, to where. */
interface StepToken {
  readonly kind: 'transfer' | 'signal';
  readonly label: string;
  readonly from: string;
  readonly to: string;
  /** The item's index in the step, so routing can find its `via`. */
  readonly item: number;
}

interface StepResult {
  readonly tokens: readonly StepToken[];
  /** Element keys highlighted for the whole step, in first-mention order. */
  readonly highlights: readonly string[];
  /** The explicit caption, or the generated one (D-030). */
  readonly caption: string;
  /** What happens, in words with the values that move ("3 moves R1 → R2"), or "pause". */
  readonly summary: string;
  readonly after: StateSnapshot;
  readonly diagnostics: readonly Diagnostic[];
}

/** Whether a transfer or signal has a route; one that has none is dropped (DL0601, DL0603). */
type Travels = (item: Transfer | Signal) => boolean;

/** Whether an element key is in the bound diagram; items naming others are skipped (DL0503). */
type Knows = (key: string) => boolean;

/** The state from `start:`, skipping elements the diagram does not have. Empty values are absent. */
export function startState(start: readonly Assignment[], knows: Knows = () => true): StateSnapshot {
  const state = new Map<string, string>();
  for (const a of start) {
    if (!knows(a.target.key)) continue;
    const value = displayText(a.value);
    if (value === '') state.delete(a.target.key);
    else state.set(a.target.key, value);
  }
  return Object.fromEntries(state);
}

/**
 * Applies `step` to `before`. Items naming an element the diagram lacks are skipped. A generated
 * caption is numbered by `position` in the list, as the controls count (A5-03); diagnostics keep
 * the number as written, which is where to look in the source.
 */
export function applyStep(
  before: StateSnapshot,
  step: Step,
  knows: Knows = () => true,
  travels: Travels = () => true,
  position: number = step.number,
): StepResult {
  const diagnostics: Diagnostic[] = [];
  const tokens: StepToken[] = [];
  const highlights: string[] = [];
  const parts: string[] = [];
  let caption: string | undefined;
  /** Transfers into each element, in listed order: value and the name as written. */
  const arrivals = new Map<string, { value: string; to: Name }[]>();
  /** The last `set` or `clear` of each element: its value (undefined clears) and how to name it. */
  const actions = new Map<string, { value: string | undefined; text: string; to: Name; item: StepItem }>();

  const ok = (...names: Name[]): boolean => names.every((n) => knows(n.key));
  step.items.forEach((item, index) => {
    switch (item.kind) {
      case 'transfer':
      case 'signal': {
        if (!ok(item.from, item.to, ...item.via) || !travels(item)) return;
        const held = Object.hasOwn(before, item.from.key) ? before[item.from.key] : undefined; // own keys only: names are author text
        const label = item.what ? displayText(item.what) : (held ?? EMPTY_TOKEN);
        const empty = !item.what && held === undefined;
        tokens.push({ kind: item.kind, label, from: item.from.key, to: item.to.key, item: index });
        if (item.kind === 'signal') {
          parts.push(`${label} is signalled ${item.from.text} → ${item.to.text}`);
          return;
        }
        parts.push(`${label} moves ${item.from.text} → ${item.to.text}`);
        if (empty) {
          diagnostics.push(
            diagnostic(
              'DL0605',
              `\`${item.from.text}\` is empty; token shown as \`${EMPTY_TOKEN}\``,
              item.span,
              {
                suggestion: `give \`${item.from.text}\` a value in \`start:\` or an earlier step, or label the token: "value": ${item.from.text} -> ${item.to.text}`,
              },
            ),
          );
          return;
        }
        const list = arrivals.get(item.to.key) ?? [];
        list.push({ value: label, to: item.to });
        arrivals.set(item.to.key, list);
        return;
      }
      case 'set': {
        const { target, value } = item.assignment;
        if (!ok(target)) return;
        const text = displayText(value);
        actions.set(target.key, {
          value: text === '' ? undefined : text,
          text: `set ${target.text} = ${text}`,
          to: target,
          item,
        });
        parts.push(`${target.text} set to ${text}`);
        return;
      }
      case 'clear':
        if (!ok(item.target)) return;
        actions.set(item.target.key, {
          value: undefined,
          text: `clear ${item.target.text}`,
          to: item.target,
          item,
        });
        parts.push(`${item.target.text} cleared`);
        return;
      case 'highlight':
        if (!ok(item.target)) return;
        if (!highlights.includes(item.target.key)) highlights.push(item.target.key);
        parts.push(`${item.target.text} highlighted`);
        return;
      case 'caption':
        caption ??= item.text; // more than one: DL0507, from the parser
        return;
    }
  });

  const after = new Map(Object.entries(before));
  for (const [key, list] of arrivals) {
    const first = list[0] as { value: string; to: Name };
    if (list.length > 1 && !actions.has(key)) {
      diagnostics.push(
        diagnostic(
          'DL0606',
          `${list.length} values arrive at \`${first.to.text}\` in step ${step.number}; it holds \`${first.value}\` (first listed)`,
          step.span,
          { suggestion: 'use `~>` for a token that only signals, so it does not compete for the value' },
        ),
      );
    }
    after.set(key, first.value);
  }
  for (const [key, action] of actions) {
    if (arrivals.has(key)) {
      diagnostics.push(
        diagnostic(
          'DL0607',
          `\`${action.text}\` overrides the transfer into \`${action.to.text}\` in step ${step.number}`,
          action.item.span,
        ),
      );
    }
    if (action.value === undefined) after.delete(key);
    else after.set(key, action.value);
  }

  const summary = parts.length > 0 ? parts.join('; ') : 'pause';
  return {
    tokens,
    highlights,
    caption: caption ?? `Step ${position}: ${summary}`,
    summary,
    after: Object.fromEntries(after),
    diagnostics,
  };
}

/** Runs every step from the start state: the state after each step, and all diagnostics. */
export function runSteps(
  start: readonly Assignment[],
  steps: readonly Step[],
  knows: Knows = () => true,
  travels: Travels = () => true,
): {
  readonly start: StateSnapshot;
  readonly steps: readonly StepResult[];
  readonly diagnostics: readonly Diagnostic[];
} {
  const first = startState(start, knows);
  const results: StepResult[] = [];
  let state = first;
  for (const [i, step] of steps.entries()) {
    const r = applyStep(state, step, knows, travels, i + 1);
    results.push(r);
    state = r.after;
  }
  return { start: first, steps: results, diagnostics: results.flatMap((r) => r.diagnostics) };
}
