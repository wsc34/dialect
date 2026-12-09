# @dialect-md/markdown-it

Dialect for [markdown-it](https://github.com/markdown-it/markdown-it): collapsible trees, pop-out page cards, tables, diagrams and click-to-play animations, written in plain Markdown.

```js
import MarkdownIt from 'markdown-it';
import dialect from '@dialect-md/markdown-it';

const md = new MarkdownIt().use(dialect, { file: 'notes.md' });
const env = {};
const html = md.render(source, env);
console.log(env.dialect.diagnostics); // also: { onDiagnostics(diagnostics, result) { … } }
```

Load `dialect.css` and `dialect.js` (from `@dialect-md/core`'s build) on the page for the interactive parts; without them, everything still reads as a document.

- **Your plugins still apply.** The plugin works at the `md.render` level: Dialect finds its own blocks, then asks this same `md` to render the prose, once for the whole document, so reference links, footnotes and other plugins work across Dialect blocks. `md.parse` and `md.renderInline` are unchanged, so Dialect blocks do not appear as tokens.
- **Options:** `file` (for diagnostics), `idPrefix` (when several documents share a page), and `onDiagnostics`.
- **Safety.** Raw HTML is escaped unless you set `html: true`. `md.validateLink` must refuse `javascript:` URLs (markdown-it's default does); the plugin throws if it does not.
- **TypeScript.** The types refer to markdown-it's, so install `@types/markdown-it` too (markdown-it ships none).
- **GFM.** Tables come with markdown-it; task lists and bare-URL autolinks are markdown-it settings or plugins of your choice.

See the [guide](https://github.com/wsc34/dialect/blob/main/docs/guide.md), the [API reference](https://github.com/wsc34/dialect/blob/main/docs/api.md) and [ADR 005](https://github.com/wsc34/dialect/blob/main/docs/adr/005-adapters-first.md) for the design.
