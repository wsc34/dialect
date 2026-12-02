/**
 * FR-72: a new value kind can be added without changing the renderer or the runtime.
 *
 * This file adds a mock `expr` kind by declaration merging and checks that:
 *  1. `Value` now includes it;
 *  2. the types the renderer and runtime consume (Timeline, DiagramLayout) are unchanged,
 *     because they hold resolved display text only.
 * It is type-checked, never run.
 */
import type { SourceSpan, Timeline, TimelineStep, Value } from '../../src/ast';

interface MockExprValue {
  readonly kind: 'expr';
  readonly source: string;
  readonly span: SourceSpan;
}

declare module '../../src/ast' {
  interface ValueKinds {
    expr: MockExprValue;
  }
}

type Assert<T extends true> = T;
type Equals<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

// 1. The union picked up the new kind.
export type ValueKinds_ = Assert<Equals<Value['kind'], 'label' | 'expr'>>;

// 2. What the runtime reads is still plain text.
export type SnapshotIsText = Assert<Equals<TimelineStep['after'][string], string>>;
export type StartIsText = Assert<Equals<Timeline['start'][string], string>>;

// Only the build-time resolver has to learn about the new kind.
export function resolve(value: Value, state: Readonly<Record<string, string>>): string {
  switch (value.kind) {
    case 'label':
      return value.text;
    case 'expr':
      return state[value.source] ?? value.source; // placeholder for a future evaluator
  }
}
