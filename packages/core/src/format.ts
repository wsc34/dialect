/**
 * Diagnostic output (WBS 2.4.1, FR-15, FR-16, docs/spec/diagnostics.md).
 *
 *   notes.md:42:7 error DL0402 unknown element "MAR2" in wire
 *     suggestion: did you mean "MAR"?
 *
 * Messages keep `code` marks (for the dev panel); this plain-text form shows them as double
 * quotes. Messages quote author text, so control characters are made visible: a crafted name
 * can never send escape sequences to the user's terminal.
 */
import type { Diagnostic, Severity } from './ast.js';

/** Sorts by position, then code, so output is deterministic (NFR-09). */
export function sortDiagnostics(diagnostics: readonly Diagnostic[]): Diagnostic[] {
  return [...diagnostics].sort(
    (a, b) => a.span.start.offset - b.span.start.offset || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0),
  );
}

export function formatDiagnostic(d: Diagnostic, file = '<input>'): string {
  const head = `${safe(file)}:${d.span.start.line}:${d.span.start.column} ${d.severity} ${d.code} ${plain(d.message)}`;
  return d.suggestion === undefined ? head : `${head}\n  suggestion: ${plain(d.suggestion)}`;
}

export function formatDiagnostics(diagnostics: readonly Diagnostic[], file?: string): string {
  return sortDiagnostics(diagnostics)
    .map((d) => formatDiagnostic(d, file))
    .join('\n');
}

export function countBySeverity(diagnostics: readonly Diagnostic[]): Record<Severity, number> {
  const counts: Record<Severity, number> = { error: 0, warning: 0, info: 0 };
  for (const d of diagnostics) counts[d.severity]++;
  return counts;
}

/** `code` marks become double quotes; then control characters are escaped. */
function plain(text: string): string {
  return safe(text.replace(/`{1,3}([^`]*)`{1,3}/g, '"$1"'));
}

/** Escapes C0, DEL, C1 and bidirectional-override characters as \u{…}. */
export function safe(text: string): string {
  return text.replace(
    /[\u0000-\u001f\u007f-\u009f‎‏‪-‮⁦-⁩]/g,
    (c) => `\\u{${(c.codePointAt(0) as number).toString(16)}}`,
  );
}
