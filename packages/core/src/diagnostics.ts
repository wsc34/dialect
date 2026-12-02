/**
 * Diagnostic construction. Severities live here, keyed by code, so a code always has the same
 * severity (docs/spec/diagnostics.md). WBS 2.4.1 completes the catalogue and adds suggestions.
 */
import type { Diagnostic, DiagnosticCode, Severity, SourceSpan } from './ast.js';

const severities = {
  DL0104: 'warning',
  DL0106: 'error',
  DL0107: 'warning',
  DL0108: 'warning',
  DL0109: 'warning',
} as const satisfies Record<DiagnosticCode, Severity>;

export type KnownCode = keyof typeof severities;

export function diagnostic(
  code: KnownCode,
  message: string,
  span: SourceSpan,
  extra: { suggestion?: string; related?: readonly SourceSpan[] } = {},
): Diagnostic {
  return { code, severity: severities[code], message, span, ...extra };
}
