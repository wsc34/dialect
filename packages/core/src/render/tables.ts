/**
 * Tables (WBS 4.2.1, FR-40). GFM tables are prose, so the host renders them; this pass makes
 * the host's table HTML accessible and CSP-safe:
 *
 * - column alignment becomes a class (`dl-align-left|center|right`): markdown-it writes
 *   `style="text-align:…"`, which a strict CSP blocks, and other engines write `align="…"`;
 * - header cells get `scope="col"`; when the top-left header cell is empty, the first column is
 *   a column of row headers (`<th scope="row">`), and that empty corner becomes a `<td>` (D-079).
 *   A cell is empty only when it holds nothing at all (an image alone is content), and an empty
 *   cell never becomes a header (A3-07);
 * - the table sits in a focusable, labelled group that scrolls sideways when it is too wide. The
 *   label names at most the first three headers, each cut to a few words (A3-07).
 *
 * Only a bare `<table>` (what GFM engines write) is touched, never one with attributes, so a
 * table an author wrote in raw HTML is left as it is. Everything kept is the host's own,
 * already escaped, markup; the label is built from the header cells' text.
 */

const TABLE = /<table>([\s\S]*?)<\/table>/g;
const ALIGN = /<(th|td)(?: style="text-align: ?(left|center|right);?"| align="(left|center|right)")>/g;
const MAX_NAMES = 3;
const MAX_WORDS = 6;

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
    // An empty corner above real column headers; an all-empty header row is a headerless table.
    const rowHeaders = blank(headers[0]?.[1] ?? 'x') && headers.slice(1).some((h) => !blank(h[1] as string));
    if (head) {
      const newHead = (head[1] as string).replace(
        /<th\b([^>]*)>([\s\S]*?)<\/th>/g,
        (_m, attrs: string, cell: string) =>
          blank(cell) ? `<td${attrs}>${cell}</td>` : `<th scope="col"${attrs}>${cell}</th>`,
      );
      // A function, so `$&` or `$1` in a cell is not read as a replacement pattern.
      body = body.replace(head[0], () => `<thead>${newHead}</thead>`);
    }
    if (rowHeaders) {
      body = body.replace(/<tbody>([\s\S]*?)<\/tbody>/, (_m, rows: string) => {
        const marked = rows.replace(
          /<tr>(\s*)<td\b([^>]*)>([\s\S]*?)<\/td>/g,
          (cell, space: string, attrs: string, content: string) =>
            blank(content) ? cell : `<tr>${space}<th scope="row"${attrs}>${content}</th>`,
        );
        return `<tbody>${marked}</tbody>`;
      });
    }
    const names = headers.map((h) => short(plain(h[1] as string))).filter((t) => t !== '');
    const more = names.length > MAX_NAMES ? ', …' : '';
    const label = names.length > 0 ? `Table: ${names.slice(0, MAX_NAMES).join(', ')}${more}` : 'Table';
    return `<div class="dl-table" role="group" tabindex="0" aria-label="${label.replaceAll('"', '&quot;')}"><table>${body}</table></div>`;
  });
}

/** Nothing at all in a cell: no text and no element (an image alone is content). */
function blank(cell: string): boolean {
  return cell.trim() === '';
}

/** A header's text for the label, cut to its first few words. Entities stay whole. */
function short(text: string): string {
  const words = text.split(' ');
  return words.length > MAX_WORDS ? `${words.slice(0, MAX_WORDS).join(' ')} …` : text;
}

/** A cell's text: tags dropped, whitespace collapsed; entities stay escaped. */
function plain(cell: string): string {
  return cell
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
