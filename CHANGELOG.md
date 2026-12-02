# Changelog

All notable changes to Dialect. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- Runtime skeleton (WBS 3.1.2): custom elements `dl-tree`, `dl-page`, `dl-diagram` and `dl-animation` upgrade lazily as they near the viewport; `pnpm build` bundles `dist/runtime/dialect.js` (0.7 KB gzipped) with a guard against bundled dependencies, eval, HTML strings and inline styles; the size budget is now enforced for JS and CSS. The gallery loads the runtime under a strict CSP.
- Base token stylesheet (WBS 3.1.1): tokens and fonts now live in `packages/core/styles/`; new `base.css` for the static output; `pnpm build` emits `dist/runtime/dialect.css` (1.8 KB gzipped) with fonts; `pnpm lint:colours` bans hard-coded colours outside the token file (FR-90); light and dark follow the system unless forced (FR-91). The gallery now uses the runtime stylesheet.
- M1 remediation (audit findings A1-01 to A1-08, A1-14): value display through one resolver (`displayText`) with a compiler test for FR-72; lines a diagram or animation cannot use are shown as written (D-059); DL0902 when prose is rendered in pieces, and the placeholder resists entity spelling (D-061); NUL becomes U+FFFD in output; near-linear emphasis processing and bounded suggestions (hostile-input timing tests); animations are a `div` with a visible name (no landmark); gallery focus ring now visible and headings nested correctly; stale docs refreshed.
- Dev gallery (WBS 2.5.2): `pnpm gallery` renders every fixture into `demo/index.html` with source, output and diagnostics, under a strict CSP. New `idPrefix` compile option so several documents can share one page. The static markup no longer creates landmarks (D-057), after an axe-core check.
- Fallback and fuzzing (WBS 2.4.2): a bug in any stage falls back to source with DL0901 (per block, or the whole document as a last resort); fault-injection tests for each stage; a fuzz harness compiling 10 000 mutated fixtures per run (no throw, balanced HTML, spans in range). Fixed: a diagnostic for a missing token at the very end of a file pointed one character past the end.
- `compile(source, host)` (WBS 2.5.1): static HTML for trees (nested lists with `#slug` links), pages (card sections, collapsible orphans, inline duplicates), diagrams (text description) and animations (step list); source fallbacks; one host pass for all prose so reference links work across Dialect blocks (R-18 closed, D-056); every author string escaped; deterministic output.
- Diagnostic formatter (WBS 2.4.1): `file:line:col severity code message` with the suggestion on the next line; deterministic order; control and bidi characters in author text are escaped. Snapshots of every fixture's diagnostics.
- Animation binding (WBS 2.3.3): `for=` resolves to a diagram anywhere in the document (DL0502 with a suggestion), duplicate diagram ids keep the first (DL0412), and unknown element names in animations give DL0503 with a suggestion. New edge-case fixture `animation-binding.md`.
- Duplicate and orphan pages (WBS 2.3.2): DL0302 names both lines and keeps the first page; DL0303 suggests the nearest node title. New edge-case fixtures `duplicate-pages.md` and `orphan-page.md`.
- Link pass, page ↔ node matching (WBS 2.3.1): `link(doc)` links each page to every node with the same matching key in any tree and at any depth, builds unique slugs, and reports repeated linking titles in one tree (DL0304).
- Animation parser (WBS 2.2.5): `start:`, numbered steps and continuation lines; transfers, `~>` signals, `via`, and `set`/`clear`/`highlight`/`caption`; step-order, caption, empty-step and late-start checks (DL0504–DL0512); `{ … }` reserved values; blocks without `for=` render as source (DL0501). A broken item is dropped without losing the rest of its step.
- Diagram parser (WBS 2.2.4): boxes, wires and buses with multi-word and quoted names, containment checks (DL0404, DL0405), connection checks with "did you mean" suggestions (DL0402), and the reserved `layout=tree|grid`, `at` and `name[index]` syntax. New DL0414 (line not understood, D-055).
- Document parser (WBS 2.2.3): `parse(source)` builds the AST with nested pages, page titles (DL0301 when missing) and diagnostics from every stage in source order. New fixture `demo/fixtures/nested-pages.md`.
- Tree parser (WBS 2.2.2): roots, nesting by indent stack, DL0201–DL0205; titles get plain text and matching keys from a small inline reader checked against markdown-it.
- Fence attributes and front matter (WBS 2.2.6): shared `key=value` reader (DL0101–DL0103) and `theme:` (DL0104, DL0105).
- Document scanner (WBS 2.2.1): finds `tree`, `diagram` and `animation` fences, `:::page` containers and front matter with exact positions; checked against markdown-it on generated documents. New diagnostic DL0109 (unclosed code fence).
- CI on GitHub Actions (WBS 2.1.2): checks on Node 24 and 26, size budgets, `pnpm audit` and a licence allowlist.
- Monorepo scaffold (WBS 2.1.1): pnpm workspaces, strict TypeScript, ESLint with project rules, Prettier and Vitest. Node 24+ (D-053).
- `@dialect-md/core` AST, link and timeline types (WBS 1.2.4).
- Specification: grammars, diagnostics catalogue, ADRs 001–006, design system and mock-ups (Phase 2).
