/**
 * The CLI's Markdown host (WBS 7.2.1, D-110): markdown-it with the Dialect plugin, plus the GFM
 * parts markdown-it leaves out by default (FR-01):
 *
 * - autolinks: `linkify` (linkify-it ships with markdown-it, so no new dependency), with
 *   GFM's `www.` links and without its bare domains (A6-04);
 * - task lists: a small core rule below, instead of a plugin dependency.
 *
 * Raw HTML stays escaped (`html: false`, D-016) unless `allowHtml` is set (`--allow-html`,
 * FR-07): then markdown-it passes it through and every prose render is sanitised before the core
 * sees it (D-112).
 */
import dialect, { type DialectOptions } from '@dialect-md/markdown-it';
import MarkdownIt from 'markdown-it';
import { sanitize } from './sanitize.js';

type Md = InstanceType<typeof MarkdownIt>;
type Rule = Parameters<Md['core']['ruler']['push']>[1];
type State = Parameters<Rule>[0];
type Token = State['tokens'][number];

export function markdownHost(options: DialectOptions = {}, allowHtml = false): Md {
  const md = new MarkdownIt({ html: allowHtml, linkify: true });
  // Before text_join, so an escaped `\[x]` (a separate token until then) is not a box.
  md.core.ruler.before('text_join', 'dialect_task_lists', taskLists);
  // GFM's extended autolinks include `www.example.com` but not a bare `example.com` (A6-04):
  // linkify-it finds both only in fuzzy mode, so the bare ones are put back as text.
  md.linkify.set({ fuzzyLink: true });
  md.core.ruler.after('linkify', 'dialect_www_only', wwwOnly);
  if (allowHtml) {
    // The plugin renders the prose through md.render as it is when the plugin is applied, so
    // wrapping it first puts the sanitiser between the engine and the core.
    const render = md.render.bind(md);
    md.render = (src, env) => sanitizeEach(render(src, env));
  }
  return md.use(dialect, options);
}

/**
 * The core renders all the prose in one pass, with a placeholder paragraph where each Dialect
 * block goes (ADR 005). Sanitising each stretch between placeholders on its own closes any tag
 * the author left open there, so author HTML cannot wrap a tree, card or diagram (A6-03): an
 * unclosed `<a>` or `<details>` ends before the next block instead of swallowing it.
 */
// Only the exact form the core's placeholder renders as, `<p>dlblockmarkerq…N</p>`: no
// attributes, no spaces, lower case (A7-01). A looser pattern let author HTML shaped like a
// placeholder (`<p onclick=…>dlblockmarker0</p>`) skip the sanitiser. Whatever matches this is a
// bare paragraph of letters and digits, so passing it through unsanitised is harmless even when
// an author wrote it.
const PLACEHOLDER = /(<p>dlblockmarkerq*\d+<\/p>\n?)/;
const sanitizeEach = (html: string): string =>
  html
    .split(new RegExp(PLACEHOLDER.source, 'g'))
    .map((part, i) => (i % 2 === 1 ? part : sanitize(part)))
    .join('');

/** Undoes a fuzzy autolink with no scheme and no `www.`: GFM leaves `example.com` as text. */
function wwwOnly(state: State): void {
  for (const block of state.tokens) {
    const children = block.children;
    if (!children) continue;
    for (let i = children.length - 1; i >= 0; i--) {
      const open = children[i] as Token;
      if (open.type !== 'link_open' || open.markup !== 'linkify') continue;
      const text = children[i + 1];
      const close = children[i + 2];
      if (!text || close?.type !== 'link_close') continue;
      const shown = text.content;
      if (/^[a-z][a-z0-9+.-]*:/i.test(shown) || /^www\./i.test(shown) || shown.includes('@')) continue;
      children.splice(i + 2, 1);
      children.splice(i, 1);
    }
  }
}

const BOX = /^\[([ xX])\] /;

/**
 * GFM task list items: a list item whose first paragraph starts `[ ] ` or `[x] ` gets a disabled
 * checkbox. The markup is fixed text, never author text, so it is safe with `html: false`.
 */
function taskLists(state: State): void {
  const tokens = state.tokens;
  for (let i = 2; i < tokens.length; i++) {
    const inline = tokens[i] as Token;
    const para = tokens[i - 1] as Token;
    const item = tokens[i - 2] as Token;
    if (inline.type !== 'inline' || para.type !== 'paragraph_open' || item.type !== 'list_item_open')
      continue;
    const first = inline.children?.[0];
    const match = first?.type === 'text' ? BOX.exec(first.content) : null;
    if (!first || !match) continue;
    first.content = first.content.slice(match[0].length);
    const box = new state.Token('html_inline', '', 0);
    box.content =
      match[1] === ' ' ? '<input type="checkbox" disabled> ' : '<input type="checkbox" checked disabled> ';
    inline.children?.unshift(box);
    item.attrJoin('class', 'task-list-item');
  }
}
