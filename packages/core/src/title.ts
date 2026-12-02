/**
 * Titles of tree nodes and pages (grammar §3.2): inline Markdown, a plain-text form and a
 * matching key (D-012).
 */
import type { Diagnostic, SourceSpan, Title } from './ast.js';
import { diagnostic } from './diagnostics.js';
import { inlineText } from './inline.js';
import { cleanText, textKey } from './text.js';

export function makeTitle(source: string, span: SourceSpan): { title: Title; diagnostics: Diagnostic[] } {
  const { text, links } = inlineText(source);
  const plain = cleanText(text);
  const diagnostics =
    links > 0
      ? [
          diagnostic(
            'DL0305',
            links === 1
              ? 'a link in a title is shown as plain text, so the node stays one clickable control'
              : `${links} links in a title are shown as plain text, so the node stays one clickable control`,
            span,
          ),
        ]
      : [];
  return { title: { source, text: plain, key: textKey(plain), span }, diagnostics };
}
