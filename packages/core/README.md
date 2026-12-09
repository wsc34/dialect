# @dialect-md/core

The core of Dialect: it turns a Markdown document with trees, pages, diagrams and animations into HTML, with a list of diagnostics. It works with any Markdown engine, and ships the browser runtime and stylesheet that make the result interactive.

Most people want one of these instead: the [`dialect` command](https://github.com/wsc34/dialect/blob/main/packages/cli/README.md), the [markdown-it plugin](https://github.com/wsc34/dialect/blob/main/packages/markdown-it/README.md) or the [remark adapter](https://github.com/wsc34/dialect/blob/main/packages/remark/README.md). Use the core directly to plug Dialect into another engine.

```js
import { compile, formatDiagnostics } from '@dialect-md/core';
import MarkdownIt from 'markdown-it';

const md = new MarkdownIt();
const { html, diagnostics } = compile(source, { renderBlocks: (markdown) => md.render(markdown) }, { file: 'notes.md' });
console.error(formatDiagnostics(diagnostics, 'notes.md'));
```

`compile` never throws because of the document: a broken block is shown as its source, with a diagnostic. The host's `renderBlocks` must escape raw HTML (or sanitise it) and refuse `javascript:` links, as markdown-it does by default.

## In the browser

Load the stylesheet and the runtime on the page that shows the HTML:

```html
<link rel="stylesheet" href="node_modules/@dialect-md/core/dist/runtime/dialect.css">
<script src="node_modules/@dialect-md/core/dist/runtime/dialect.js" defer></script>
```

They are also exported as `@dialect-md/core/dialect.css` and `@dialect-md/core/dialect.js` for bundlers, with `dialect-system-fonts.css` (no bundled fonts) and the fonts under `@dialect-md/core/fonts/`. The runtime has no dependencies, is about 12 KB compressed, and runs under a strict Content Security Policy. Without it, the page still shows everything: a tree's deeper levels and the card pages appear after at most 4 seconds, once the stylesheet gives up waiting for the runtime. With a bundler, import both for their side effects (`import '@dialect-md/core/dialect.js'`, `import '@dialect-md/core/dialect.css'`); the package declares them, so they are kept.

## Reference

- [API reference](https://github.com/wsc34/dialect/blob/main/docs/api.md): every export, generated from the types.
- [Writing with Dialect](https://github.com/wsc34/dialect/blob/main/docs/guide.md) and the [diagnostics](https://github.com/wsc34/dialect/blob/main/docs/spec/diagnostics.md).
- [Theming](https://github.com/wsc34/dialect/blob/main/docs/theming.md): the `--dl-*` design tokens.

MIT licence; the fonts are under the SIL Open Font License (see `THIRD_PARTY_NOTICES.md`).
