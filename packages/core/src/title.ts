/**
 * Titles of tree nodes and pages (grammar §3.2): inline Markdown, a plain-text form and a
 * matching key (D-012).
 */
import type { Diagnostic, SourceSpan, Title } from './ast.js';
import { diagnostic } from './diagnostics.js';
import { inlineText } from './inline.js';
import { cleanText, textKey } from './text.js';

/**
 * Bidirectional embedding, override and isolate controls (U+202A–U+202E, U+2066–U+2069). They
 * are invisible, and in a title they can make it display in a misleading order (M1 audit
 * A1-16), so they are removed. Titles still show right-to-left text in its natural order.
 */
const BIDI_CONTROLS = /[\u202A-\u202E\u2066-\u2069]/g;

export function makeTitle(raw: string, span: SourceSpan): { title: Title; diagnostics: Diagnostic[] } {
  const diagnostics: Diagnostic[] = [];
  const source = raw.replace(BIDI_CONTROLS, '');
  if (source !== raw) {
    diagnostics.push(
      diagnostic(
        'DL0306',
        'invisible bidirectional control characters in a title were removed, so it cannot display in a misleading order',
        span,
      ),
    );
  }
  const { text, links } = inlineText(source);
  const plain = cleanText(text);
  if (links > 0) {
    diagnostics.push(
      diagnostic(
        'DL0305',
        links === 1
          ? 'a link in a title is shown as plain text, so the node stays one clickable control'
          : `${links} links in a title are shown as plain text, so the node stays one clickable control`,
        span,
      ),
    );
  }
  return { title: { source, text: plain, key: textKey(plain), span }, diagnostics };
}
