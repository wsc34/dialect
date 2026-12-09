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

/**
 * One diagnostic as the CLI prints it: `file:line:col severity code message`, and the suggestion,
 * if any, indented on the next line (FR-16).
 */
export function formatDiagnostic(d: Diagnostic, file = '<input>'): string {
  const head = `${safe(file)}:${d.span.start.line}:${d.span.start.column} ${d.severity} ${d.code} ${plain(d.message)}`;
  return d.suggestion === undefined ? head : `${head}\n  suggestion: ${plain(d.suggestion)}`;
}

/** Every diagnostic, sorted, one after another, as `formatDiagnostic` prints them. */
export function formatDiagnostics(diagnostics: readonly Diagnostic[], file?: string): string {
  return sortDiagnostics(diagnostics)
    .map((d) => formatDiagnostic(d, file))
    .join('\n');
}

/** How many errors, warnings and infos there are. */
export function countBySeverity(diagnostics: readonly Diagnostic[]): Record<Severity, number> {
  const counts: Record<Severity, number> = { error: 0, warning: 0, info: 0 };
  for (const d of diagnostics) counts[d.severity]++;
  return counts;
}

/** `code` marks become double quotes; then control characters are escaped. */
function plain(text: string): string {
  return safe(text.replace(/`{1,3}([^`]*)`{1,3}/g, '"$1"'));
}

/** Escapes C0, DEL, C1 and bidirectional-control characters as \u{…}. */
function safe(text: string): string {
  let out = '';
  for (const ch of text) {
    const code = ch.codePointAt(0) as number;
    out += isUnsafe(code) ? `\\u{${code.toString(16)}}` : ch;
  }
  return out;
}

/** Characters a terminal may act on, or that reorder text invisibly ("trojan source"). */
function isUnsafe(code: number): boolean {
  return (
    code <= 0x1f ||
    (code >= 0x7f && code <= 0x9f) ||
    code === 0x200e ||
    code === 0x200f ||
    (code >= 0x202a && code <= 0x202e) ||
    (code >= 0x2066 && code <= 0x2069)
  );
}
