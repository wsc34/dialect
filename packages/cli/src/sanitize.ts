/**
 * `--allow-html` (WBS 7.2.3, FR-07, D-016, D-112): the author's raw HTML is let through an
 * allowlist at build time. The sanitiser runs on the prose the Markdown engine renders, before
 * the core adds anything, so Dialect's own markup never passes through it and author HTML can
 * never imitate it (no `id`, `class` beyond code languages and task items, `data-*` or custom
 * elements).
 *
 * Removed: scripts, styles and every other tag not listed, event handlers, `style` attributes
 * (table alignment becomes `align`, which the core turns into classes, D-079), and URLs other than
 * http(s), mailto, relative ones and image `data:` URLs.
 */
import sanitizeHtml from 'sanitize-html';

const TAGS = [
  ...['p', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre', 'div', 'span'],
  ...['em', 'strong', 'del', 's', 'ins', 'code', 'kbd', 'samp', 'var', 'sub', 'sup', 'mark', 'small'],
  ...['abbr', 'q', 'cite', 'dfn', 'a', 'img', 'figure', 'figcaption', 'details', 'summary'],
  ...['ul', 'ol', 'li', 'dl', 'dt', 'dd', 'input'],
  ...['table', 'caption', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td'],
];

/** `style="text-align:right"` (markdown-it's table alignment) becomes `align="right"`. */
const ALIGN = /(?:^|;)\s*text-align\s*:\s*(left|right|center)\s*(?:;|$)/i;
const cell = (tagName: string, attribs: sanitizeHtml.Attributes): sanitizeHtml.Tag => {
  const { style, align, ...rest } = attribs;
  const value = ALIGN.exec(style ?? '')?.[1]?.toLowerCase() ?? align;
  return { tagName, attribs: value === undefined ? rest : { ...rest, align: value } };
};
const ALIGN_VALUES = { name: 'align', multiple: false, values: ['left', 'right', 'center'] };
const DATA_IMAGE = /^data:image\/(?:gif|png|jpeg|webp);/i;

const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: TAGS,
  allowedAttributes: {
    a: ['href', 'title'],
    img: ['src', 'alt', 'title', 'width', 'height'],
    abbr: ['title'],
    dfn: ['title'],
    q: ['cite'],
    ol: ['start', 'reversed'],
    li: ['class'],
    code: ['class'],
    details: ['open'],
    th: [ALIGN_VALUES, 'colspan', 'rowspan', 'scope'],
    td: [ALIGN_VALUES, 'colspan', 'rowspan'],
    input: ['type', 'checked', 'disabled'],
  },
  allowedClasses: { li: ['task-list-item'], code: [/^language-[\w-]+$/] },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesByTag: { img: ['http', 'https', 'data'] },
  allowedSchemesAppliedToAttributes: ['href', 'src', 'cite'],
  allowProtocolRelative: false,
  disallowedTagsMode: 'discard',
  // Only a checkbox, and only a disabled one (a GFM task item).
  exclusiveFilter: (frame) => frame.tag === 'input' && frame.attribs['type'] !== 'checkbox',
  transformTags: {
    th: cell,
    td: cell,
    input: (tagName, attribs) => ({ tagName, attribs: { ...attribs, disabled: '' } }),
    img: (tagName, attribs) => {
      const { src, ...rest } = attribs;
      const keep = src !== undefined && (!/^\s*data:/i.test(src) || DATA_IMAGE.test(src.trim()));
      return { tagName, attribs: keep ? { ...rest, src } : rest };
    },
  },
};

/** The author's prose HTML with everything not on the allowlist removed. */
export function sanitize(html: string): string {
  return sanitizeHtml(html, OPTIONS);
}
