/**
 * The CLI's Markdown host (WBS 7.2.1, D-110): markdown-it with the Dialect plugin, plus the GFM
 * parts markdown-it leaves out by default (FR-01):
 *
 * - autolinks: `linkify` (linkify-it ships with markdown-it, so no new dependency);
 * - task lists: a small core rule below, instead of a plugin dependency.
 *
 * Raw HTML stays escaped (`html: false`, D-016); `--allow-html` (WBS 7.2.3) is the only way in.
 */
import dialect, { type DialectOptions } from '@dialect-md/markdown-it';
import MarkdownIt from 'markdown-it';

type Md = InstanceType<typeof MarkdownIt>;
type Rule = Parameters<Md['core']['ruler']['push']>[1];
type State = Parameters<Rule>[0];
type Token = State['tokens'][number];

export function markdownHost(options: DialectOptions = {}): Md {
  const md = new MarkdownIt({ html: false, linkify: true });
  // Before text_join, so an escaped `\[x]` (a separate token until then) is not a box.
  md.core.ruler.before('text_join', 'dialect_task_lists', taskLists);
  return md.use(dialect, options);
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
