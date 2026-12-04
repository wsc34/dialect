# ADR 005: Adapters supported first, and the host interface

- Status: **accepted** at Gate 3, 2026-12-02 (D-051)
- Related: D-002, FR-80 to FR-85, R-10, ADR 001

## Context

The core must never import an adapter (FR-80), and the core alone decides what is a Dialect block (ADR 001). But page bodies and tree titles contain ordinary Markdown, which only the host renders. D-002 sets the order:

- markdown-it and the CLI in the MVP;
- remark as a Should;
- Obsidian later.

## Decision

**Order:** the markdown-it adapter first. The CLI uses it, so the CLI and the plugin produce identical output (FR-81). Then remark (FR-82), then Obsidian after v1 (FR-83).

**Host interface.** The core exposes one entry point and asks the host for three Markdown services:

```ts
interface MarkdownHost {
  renderBlocks(markdown: string): string;   // block Markdown -> HTML (page bodies, prose chunks)
  renderInline(markdown: string): string;   // inline Markdown -> HTML (tree and page titles)
  inlineText(markdown: string): string;     // inline Markdown -> plain text (matching keys, AS-5)
}

function compile(source: string, host: MarkdownHost, options?: CompileOptions): {
  html: string;
  diagnostics: Diagnostic[];
};
```

**How a host plugs in:**

1. The core scans the source. It parses and links the Dialect blocks, and lays out and compiles the diagrams and animations.
2. It then calls `host.renderBlocks` for each Markdown chunk, including chunks inside pages, and assembles the final HTML itself.
3. **markdown-it adapter.** It wraps `md.render`: it creates a `MarkdownHost` from the same `md` instance (so the author's other plugins still apply) and calls `compile`.
4. **remark adapter.** It does the same with a unified processor.
5. Neither adapter registers fence or container rules of its own, so there is nothing for them to disagree on (R-10).

## Amendment (WBS 2.5.1, D-056)

Two refinements, found while building the render skeleton:

1. **One prose pass (closes R-18).** Rendering each Markdown chunk separately would break reference links, footnotes and other document-wide Markdown across Dialect blocks. Instead, the core replaces every Dialect block and page boundary with a placeholder paragraph, calls `host.renderBlocks` **once** on the whole prose document, and splits the result at the placeholders. The placeholder is a letters-only token chosen so that it does not occur in the source. If a host plugin, or an unclosed HTML comment with `html: true`, swallows a placeholder, the core falls back to one render per chunk; `compile` reports this as `proseFallback`.
2. **The core reads titles itself.** `renderInline` and `inlineText` are dropped from the interface: the core computes a title's plain text with its own inline reader (checked against markdown-it, see `grammar-tree-page.md` §3.2) and escapes titles itself. Matching keys and slugs therefore cannot differ between hosts (FR-81, FR-82), and no host HTML ever lands inside a clickable node. The interface is now:

```ts
interface MarkdownHost {
  renderBlocks(markdown: string): string;   // block Markdown -> HTML; raw HTML escaped unless the author opted in (D-016)
}
```

Styled titles (emphasis, code) will be rendered by the core in WBS 3.2.x.

## Amendment (WBS 7.1.1, D-108): the host's safety contract

`renderBlocks` renders author prose, so the host is responsible for it (A1-15):

- **URLs.** Links and images must never carry `javascript:`, `vbscript:`, `file:` or non-image `data:` URLs, however they are spelled (case, entities, control characters). markdown-it's default `validateLink` does this; the markdown-it adapter checks at `use` time that `md.validateLink` refuses a `javascript:` URL and throws otherwise. Its tests run a corpus of spellings through inline links, images, autolinks and reference definitions, in prose and inside pages.
- **Raw HTML** is escaped unless the author opted in (`html: true` in markdown-it, D-016). Sanitising opted-in HTML is the CLI's `--allow-html` (FR-07, WBS 7.2.3).
- **The core's own output** never takes a URL from author text: links in tree titles are shown as text (DL0305), and every link the core writes points at an id it made.

The adapter is `md.use(dialect, options)`: `options` are the core's `CompileOptions` plus `onDiagnostics`; each render also leaves `{ diagnostics, proseFallback }` in the `env` object passed to `md.render`.

## Amendment (WBS 7.1.2, D-109): the remark adapter

`@dialect-md/remark` exports `dialect(source, options)` and `remarkHost(options)`. A unified processor cannot be wrapped the way `md.render` can, so the adapter builds the host processor itself: remark-parse, remark-gfm, the author's `remarkPlugins`, remark-rehype, the author's `rehypePlugins`, a URL filter, rehype-stringify. remark does not filter URLs, so the filter (the adapter's own code, no dependency) removes the same schemes as markdown-it's `validateLink` from every element, after every author plugin. Raw HTML is dropped unless `allowDangerousHtml` is set (D-016).

## Consequences

- One scanner, one renderer, and the same output from every host. The shared fixture suite compares the adapters (FR-81, FR-82).
- Author plugins for prose (e.g. footnotes, KaTeX) still work, because the host renders all prose.
- Trade-off: a markdown-it user who calls `md.parse` to get tokens will not see Dialect blocks as tokens. The plugin works at the `render` level. This is documented. A token-level API can be added later if anyone needs it.
- Obsidian (after v1) renders a block at a time and cannot give a whole-document view, so its link pass will need the vault's file contents. This is noted for that later ADR.
