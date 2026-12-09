/**
 * Diagnostic construction. Every code and its severity is listed here, matching
 * docs/spec/diagnostics.md, so a code always has the same severity. WBS 2.4.1 adds the
 * formatter and suggestion helpers.
 */
import type { Diagnostic, Severity, SourceSpan } from './ast.js';

const severities = {
  // Document, attributes, front matter, directive fences
  DL0101: 'warning',
  DL0102: 'warning',
  DL0103: 'warning',
  DL0104: 'warning',
  DL0105: 'info',
  DL0106: 'error',
  DL0107: 'warning',
  DL0108: 'warning',
  DL0109: 'warning',
  DL0110: 'info',
  // Tree
  DL0201: 'warning',
  DL0202: 'warning',
  DL0203: 'warning',
  DL0204: 'warning',
  DL0205: 'warning',
  // Pages and linking
  DL0301: 'error',
  DL0302: 'error',
  DL0303: 'warning',
  DL0304: 'info',
  DL0305: 'info',
  DL0306: 'warning',
  // Diagram
  DL0401: 'error',
  DL0402: 'error',
  DL0403: 'warning',
  DL0404: 'error',
  DL0405: 'error',
  DL0406: 'warning',
  DL0407: 'warning',
  DL0408: 'info',
  DL0409: 'info',
  DL0410: 'info',
  DL0411: 'warning',
  DL0412: 'error',
  DL0413: 'warning',
  DL0414: 'error',
  DL0415: 'info',
  // Animation
  DL0501: 'error',
  DL0502: 'error',
  DL0503: 'error',
  DL0504: 'warning',
  DL0505: 'warning',
  DL0506: 'warning',
  DL0507: 'warning',
  DL0508: 'info',
  DL0509: 'warning',
  DL0510: 'info',
  DL0511: 'error',
  DL0512: 'warning',
  DL0513: 'warning',
  // Routing and state
  DL0601: 'error',
  DL0602: 'error',
  DL0603: 'error',
  DL0604: 'error',
  DL0605: 'warning',
  DL0606: 'info',
  DL0607: 'info',
  // Internal
  DL0901: 'error',
  DL0902: 'info',
} as const satisfies Record<`DL${number}`, Severity>;

type KnownCode = keyof typeof severities;

export const ALL_CODES = Object.keys(severities) as readonly KnownCode[];

export function severityOf(code: KnownCode): Severity {
  return severities[code];
}

export function diagnostic(
  code: KnownCode,
  message: string,
  span: SourceSpan,
  extra: { suggestion?: string; related?: readonly SourceSpan[] } = {},
): Diagnostic {
  return { code, severity: severities[code], message, span, ...extra };
}
