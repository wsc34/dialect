/**
 * The build-time value resolver (FR-72). This is the only code that knows the value kinds:
 * everything after it (renderer, timeline, runtime) sees display text only. Adding a kind to
 * `ValueKinds` makes `displayText` fail to compile until the new kind is handled here, and
 * nowhere else (checked by test/types/value-resolver.test.ts).
 */
import type { Value } from './ast.js';

export function displayText(value: Value): string {
  switch (value.kind) {
    case 'label':
      return value.text;
    default: {
      const kind: never = value.kind;
      throw new Error(`unknown value kind: ${String(kind)}`);
    }
  }
}
