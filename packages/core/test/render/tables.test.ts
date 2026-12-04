/**
 * Tables (WBS 4.2.1, FR-40): the host's GFM tables become accessible and CSP-safe.
 */
import MarkdownIt from 'markdown-it';
import { describe, expect, it } from 'vitest';
import { enhanceTables } from '../../src/render/tables.js';

const md = new MarkdownIt();
const table = (src: string) => enhanceTables(md.render(src));

describe('tables (FR-40)', () => {
  it('turns alignment into classes, so no style attribute is left (strict CSP)', () => {
    const html = table('| A | B | C |\n|:--|:-:|--:|\n| 1 | 2 | 3 |\n');
    expect(html).not.toContain('style=');
    expect(html).toContain('<th scope="col" class="dl-align-left">A</th>');
    expect(html).toContain('<td class="dl-align-center">2</td>');
    expect(html).toContain('<td class="dl-align-right">3</td>');
  });

  it('also accepts the align attribute other engines write', () => {
    const html = enhanceTables(
      '<table><thead><tr><th align="right">A</th></tr></thead><tbody><tr><td align="right">1</td></tr></tbody></table>',
    );
    expect(html).toContain('<th scope="col" class="dl-align-right">A</th>');
    expect(html).toContain('<td class="dl-align-right">1</td>');
  });

  it('wraps the table in a focusable group named after its headers', () => {
    const html = table('| Register | Holds |\n|---|---|\n| PC | Next address |\n');
    expect(
      html.startsWith(
        '<div class="dl-table" role="group" tabindex="0" aria-label="Table: Register, Holds"><table>',
      ),
    ).toBe(true);
    expect(html.trimEnd().endsWith('</table></div>')).toBe(true);
    expect(html).not.toContain('scope="row"');
  });

  it('makes the first column row headers when the corner cell is empty (D-079)', () => {
    const html = table(
      '| | Cache | Main memory |\n|---|---|---|\n| Speed | Fast | Slower |\n| Size | Small | Large |\n',
    );
    expect(html).toContain('<thead>\n<tr>\n<td></td>\n<th scope="col">Cache</th>');
    expect(html).toContain('<th scope="row">Speed</th>\n<td>Fast</td>');
    expect(html).toContain('<th scope="row">Size</th>');
    expect(html).toContain('aria-label="Table: Cache, Main memory"');
  });

  it('keeps header markup, and escapes the label', () => {
    const html = table('| **"Bold"** & <i> | `x` |\n|---|---|\n| 1 | 2 |\n');
    expect(html).toContain('aria-label="Table: &quot;Bold&quot; &amp; &lt;i&gt;, x"');
    expect(html).toContain('<th scope="col"><strong>&quot;Bold&quot;</strong> &amp; &lt;i&gt;</th>');
  });

  it('copies cell text literally, even replacement patterns', () => {
    const html = table(['| $& | $1 |', '|---|---|', "| $` | $' |", ''].join('\n'));
    expect(html).toContain(['<th scope="col">$&amp;</th>', '<th scope="col">$1</th>'].join('\n'));
    expect(html).toContain(['<td>$`</td>', "<td>$'</td>"].join('\n'));
  });

  it('treats an image as content: an image-only corner is a column header (A3-07)', () => {
    const html = table('| ![CPU](cpu.png) | Speed |\n|---|---|\n| PC | Fast |\n');
    expect(html).toContain('<th scope="col"><img src="cpu.png" alt="CPU"></th>');
    expect(html).not.toContain('scope="row"');
  });

  it('never makes an empty cell a header (A3-07)', () => {
    const emptyHead = table('|  |  |\n|---|---|\n| 1 | 2 |\n');
    expect(emptyHead).not.toMatch(/<th[ >]/);
    expect(emptyHead).toContain('aria-label="Table"');
    const html = table('| | A |\n|---|--:|\n|  | 1 |\n| B | 2 |\n');
    expect(html).toContain('<tr>\n<td></td>\n<td class="dl-align-right">1</td>');
    expect(html).toContain('<th scope="row">B</th>');
  });

  it('names at most three headers in the label, each cut to six words (A3-07)', () => {
    const long = Array.from({ length: 200 }, () => 'word').join(' ');
    expect(table(`| ${long} | B |\n|---|---|\n| 1 | 2 |\n`)).toContain(
      'aria-label="Table: word word word word word word …, B"',
    );
    expect(table('| A | B | C | D |\n|---|---|---|---|\n| 1 | 2 | 3 | 4 |\n')).toContain(
      'aria-label="Table: A, B, C, …"',
    );
  });

  it('leaves raw HTML tables and other markup alone', () => {
    const raw = '<table class="mine"><tr><td style="text-align:right">1</td></tr></table>';
    expect(enhanceTables(raw)).toBe(raw);
    expect(enhanceTables('<p>No tables</p>')).toBe('<p>No tables</p>');
  });
});
