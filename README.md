# Dialect

**Notes in plain Markdown that become interactive web pages:** topic trees, pages that pop out as cards, tables, structured diagrams with buses, and click-to-play animations of values moving through them. The source stays ordinary Markdown, readable on GitHub, in Obsidian, or in any text editor.

**[See the gallery →](https://wsc34.github.io/dialect/)**

````markdown
```tree
AQA 7517
- 4.6 Fundamentals of computer systems
- 4.7 Fundamentals of computer organisation and architecture
```

:::page 4.7 Fundamentals of computer organisation and architecture
The processor fetches each instruction from memory.

```diagram id=cpu
box CPU: CU, PC, MAR, MDR, CIR
box Main Memory
wire PC -> MAR
wire MDR -> CIR
bus address: MAR -> Main Memory
bus data: MDR <-> Main Memory
bus control: CU <-> Main Memory
```

```animation for=cpu
start: PC = 0
1: PC -> MAR
2: MAR -> Main Memory; "read": CU ~> Main Memory
3: "inst": Main Memory -> MDR
4: MDR -> CIR
```
:::
````

The tree becomes a chart; clicking 4.7 opens its page as a card; clicking the diagram plays the fetch, with each value travelling along the buses and every step read out to screen readers.

## Use it

**From the command line** (`@dialect-md/cli`, command `dialect`):

```bash
dialect build notes.md                    # notes.html: one self-contained, offline file
dialect build notes/ --site -o site/      # a static site, one page per .md file
dialect build notes.md --watch            # rebuild on save, with a live preview
```

**In your own pipeline:** a [markdown-it plugin](packages/markdown-it/README.md) (`@dialect-md/markdown-it`) and a [remark adapter](packages/remark/README.md) (`@dialect-md/remark`), both on the host-independent [core](docs/api.md) (`@dialect-md/core`). Load `dialect.css` and `dialect.js` on the page for the interactive parts.

> Dialect is not yet published to npm. Until the first release, build it from source: see [working on Dialect](docs/contributing.md).

## Documentation

- **[Writing with Dialect](docs/guide.md)**: the guide, with examples of every block.
- [Diagnostics](docs/spec/diagnostics.md): every message the build can give, and what to do about it.
- [CLI reference](packages/cli/README.md) · [API reference](docs/api.md) · [Theming](docs/theming.md) · [Performance](docs/performance.md)
- Formal grammars: [tree and page](docs/spec/grammar-tree-page.md), [diagram](docs/spec/grammar-diagram.md), [animation](docs/spec/grammar-animation.md)
- [Changelog](CHANGELOG.md) · [Working on Dialect](docs/contributing.md)

## What it promises

- **Readable without it.** Every file reads as normal Markdown; without JavaScript, every page still shows all its content; printed, everything is laid out flat.
- **Accessible.** WCAG 2.2 AA, checked with axe in three browsers; keyboard operable; built for screen readers (tree structure and live step captions checked automatically); and it respects reduced motion.
- **Safe with untrusted notes.** Author text is always escaped, nothing runs it, and pages work under a strict Content Security Policy.
- **Small and fast.** A runtime of about 12 KB compressed with no dependencies, built lazily: cards, diagrams and animations start only when needed.
- **Mistakes never break a page.** A broken block shows as its source, with a message saying where and why.

Browsers: the last two versions of Chrome, Edge, Firefox and Safari (desktop and iOS), and Firefox ESR.

MIT licence. The bundled fonts (Source Serif 4, Atkinson Hyperlegible Next and Mono) are under the SIL Open Font Licence.
