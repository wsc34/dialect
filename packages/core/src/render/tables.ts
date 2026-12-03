/**
 * Tables (WBS 4.2.1, FR-40). GFM tables are prose, so the host renders them; this pass makes
 * the host's table HTML accessible and CSP-safe:
 *
 * - column alignment becomes a class (`dl-align-left|center|right`): markdown-it writes
 *   `style="text-align:…"`, which a strict CSP blocks, and other engines write `align="…"`;
 * - header cells get `scope="col"`; when the top-left header cell is empty, the first column is
 *   a column of row headers (`<th scope="row">`), and that empty corner becomes a `<td>` (D-079);
 * - the table sits in a focusable, labelled group that scrolls sideways when it is too wide.
 *
 * Only a bare `<table>` (what GFM engines write) is touched, never one with attributes, so a
 * table an author wrote in raw HTML is left as it is. Everything kept is the host's own,
 * already escaped, markup; the label is built from the header cells' text.
 */

const TABLE = /<table>([\s\S]*?)<\/table>/g;
const ALIGN = /<(th|td)(?: style="text-align: ?(left|center|right);?"| align="(left|center|right)")>/g;

export function enhanceTables(html: string): string {
  if (!html.includes('<table>')) return html;
  return html.replace(TABLE, (whole, inner: string) => {
    if (inner.includes('<table')) return whole;
    let body = inner.replace(
      ALIGN,
      (_m, tag: string, a?: string, b?: string) => `<${tag} class="dl-align-${a ?? b}">`,
    );
    const head = /<thead>([\s\S]*?)<\/thead>/.exec(body);
    const headers = head ? [...(head[1] as string).matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/g)] : [];
    const rowHeaders = headers.length > 1 && plain(headers[0]?.[1] ?? '') === '';
    if (head) {
      let first = true;
      const newHead = (head[1] as string).replace(
        /<th\b([^>]*)>([\s\S]*?)<\/th>/g,
        (_m, attrs: string, cell: string) => {
          if (first && rowHeaders) {
            first = false;
            return `<td${attrs}>${cell}</td>`;
          }
          first = false;
          return `<th scope="col"${attrs}>${cell}</th>`;
        },
      );
      // A function, so `$&` or `$1` in a cell is not read as a replacement pattern.
      body = body.replace(head[0], () => `<thead>${newHead}</thead>`);
    }
    if (rowHeaders) {
      body = body.replace(
        /<tbody>([\s\S]*?)<\/tbody>/,
        (_m, rows: string) =>
          `<tbody>${rows.replace(/<tr>(\s*)<td\b([^>]*)>([\s\S]*?)<\/td>/g, '<tr>$1<th scope="row"$2>$3</th>')}</tbody>`,
      );
    }
    const names = headers.map((h) => plain(h[1] as string)).filter((t) => t !== '');
    const label = names.length > 0 ? `Table: ${names.join(', ')}` : 'Table';
    return `<div class="dl-table" role="group" tabindex="0" aria-label="${label.replaceAll('"', '&quot;')}"><table>${body}</table></div>`;
  });
}

/** A cell's text: tags dropped, whitespace collapsed; entities stay escaped. */
function plain(cell: string): string {
  return cell
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
