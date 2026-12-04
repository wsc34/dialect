# @dialect-md/remark

Dialect with [unified](https://unifiedjs.com/)/remark rendering the prose: collapsible trees, pop-out page cards, tables, diagrams and click-to-play animations, written in plain Markdown.

```js
import { dialect } from '@dialect-md/remark';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';

const { html, diagnostics } = dialect(source, {
  file: 'notes.md',
  remarkPlugins: [remarkMath],
  rehypePlugins: [rehypeKatex],
});
```

Load `dialect.css` and `dialect.js` (from `@dialect-md/core`'s build) on the page for the interactive parts; without them, everything still reads as a document.

- **The processor** is built for you: remark-parse, remark-gfm (tables, strikethrough, task lists, autolinks), your remark plugins, remark-rehype, your rehype plugins, a URL filter, rehype-stringify. Dialect finds its own blocks, then renders all the prose in one pass, so reference links and footnotes work across Dialect blocks.
- **Safety.** Raw HTML is dropped unless you set `allowDangerousHtml: true`. `javascript:`, `vbscript:`, `file:` and non-image `data:` URLs are removed from the output after every plugin has run.
- **Peer dependencies:** `unified`, `remark-parse`, `remark-gfm`, `remark-rehype`, `rehype-stringify`.

See `docs/adr/005-adapters-first.md` for the design.
