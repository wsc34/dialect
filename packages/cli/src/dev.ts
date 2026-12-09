/**
 * The `--dev` diagnostics panel (WBS 7.2.3, FR-17, D-112): static HTML at the top of the page, a
 * `<details>` disclosure, so it needs no script and is keyboard operable as it is. Every field is
 * escaped: messages quote author text. A production build never calls this.
 */
import { countBySeverity, sortDiagnostics, type Diagnostic } from '@dialect-md/core';

export function devPanel(diagnostics: readonly Diagnostic[], file: string): string {
  const c = countBySeverity(diagnostics);
  const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
  const summary =
    diagnostics.length === 0
      ? 'Dialect: no problems found'
      : `Dialect: ${count(c.error, 'error', 'errors')}, ${count(c.warning, 'warning', 'warnings')}, ${c.info} info`;
  const items = sortDiagnostics(diagnostics).map((d) => {
    const where = `${file}:${d.span.start.line}:${d.span.start.column}`;
    const suggestion = d.suggestion === undefined ? '' : `<br>Suggestion: ${escape(d.suggestion)}`;
    return `<li><code>${escape(where)}</code> ${d.severity} <code>${d.code}</code>: ${escape(d.message)}${suggestion}</li>`;
  });
  const list = items.length === 0 ? '' : `\n<ol>\n${items.join('\n')}\n</ol>`;
  return `<details class="dl-dev"${c.error > 0 ? ' open' : ''}>\n<summary>${summary}</summary>${list}\n</details>\n`;
}

const escape = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
