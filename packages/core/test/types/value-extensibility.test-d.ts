/**
 * FR-72: a new value kind can be added without changing the renderer or the runtime.
 *
 * Adds a mock `expr` kind by declaration merging and checks that:
 *  1. `Value` now includes it;
 *  2. the types the renderer and runtime consume (Timeline) are unchanged, because they hold
 *     resolved display text only.
 *
 * Type-checked by Vitest using tsconfig.typetests.json, which is separate from the main
 * program so this augmentation never leaks into production code.
 */
import { describe, expectTypeOf, it } from 'vitest';
import type { SourceSpan, Timeline, TimelineStep, Value } from '../../src/ast.js';

interface MockExprValue {
  readonly kind: 'expr';
  readonly source: string;
  readonly span: SourceSpan;
}

declare module '../../src/ast.js' {
  interface ValueKinds {
    expr: MockExprValue;
  }
}

describe('value extensibility (FR-72)', () => {
  it('adds the new kind to the Value union', () => {
    expectTypeOf<Value['kind']>().toEqualTypeOf<'label' | 'expr'>();
  });

  it('leaves the runtime-facing timeline as plain text', () => {
    expectTypeOf<TimelineStep['after'][string]>().toEqualTypeOf<string>();
    expectTypeOf<Timeline['start'][string]>().toEqualTypeOf<string>();
  });
});
