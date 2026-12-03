# M2 audit: tree and page cards

- **Milestone:** M2 (WBS 3.1.1–3.3.6), plus the M1 follow-up work (A1-09, A1-10, A1-13)
- **Date:** 2026-12-02
- **Auditor:** independent subagent, no build context
- **Commit audited:** `1c45017` (working tree clean before and after the audit)

## Method

1. Read `CLAUDE.md`, the brief (§1 locked decisions), `docs/requirements.md` (FR-12, FR-13, FR-20–FR-35, FR-90–FR-93, NFR-01–NFR-12), `docs/wbs.md` (§3.0 and the Definition of Done), `docs/traceability.md`, `docs/decision-log.md` (D-057 to D-073), `docs/design/design-system.md` §6, `docs/risks.md` and `docs/audits/M1-audit.md`.
2. Read all of `packages/core/src/runtime/` (`index.ts`, `elements.ts`, `lazy.ts`, `events.ts`, `print.ts`, `tree.ts`, `cards.ts`), the card, tree and print parts of `packages/core/styles/base.css` and `tokens.css`, `scripts/build-runtime.mjs`, `scripts/check-size.mjs`, the CI workflow, the harness and every spec in `e2e/`.
3. Ran `pnpm check`, `pnpm build` and the full Playwright suite four times. Regenerated the gallery from the committed script and fixtures and diffed it against `demo/index.html`.
4. Checked CI history with `gh run list --branch main --limit 40` and `gh run view` on every red run since the M1 gate.
5. Wrote throwaway Playwright probes (`e2e/_audit_*.spec.ts`, all deleted) for history races, Forward traversal, print with an open card, in-page links to card pages, chevron size, malformed `#page=` hashes, drag-selection onto the backdrop, and a hostile-title document compiled by the core and served under the strict CSP.

Severity scale, as at M1: **Critical** (must fix before the gate closes), **Major** (fix before the next milestone builds on it), **Minor** (fix during M3), **Note** (record or watch). Every finding is **Open**: this audit changes no code.

## Verdict

**Pass with conditions.**

The tree and card runtime is well built. It builds no HTML from strings, uses no `eval` and sets no inline style attributes, and it held against every hostile title and hash I tried. Every M2 browser test passes in Chromium, Firefox and WebKit, locally (four runs, no flakes) and in CI at HEAD. I found no Critical or Major problem. The conditions are:

- fix three interaction defects: closing the card on drag-select (A2-01), the small chevron target (A2-02) and dead in-page links to card pages (A2-04);
- the user ratifies two narrowed acceptance criteria (A2-05) and answers the open process question A1-11, which recurred in M2 (A2-06).

| Severity | Count |
|----------|------:|
| Critical | 0 |
| Major | 0 |
| Minor | 8 |
| Note | 9 |

## What was run

| Check | Result |
|-------|--------|
| `pnpm check` (with `COREPACK_ENABLE_DOWNLOAD_PROMPT=0`) | **Exit 0.** Typecheck, ESLint, lint-rule proofs, colour lint, dead exports (self-test passes; none found), Prettier, Vitest **25 files, 273 tests**, no type errors. Sizes: runtime JS **5.3 KB** of 30 KB gzipped, CSS **2.9 KB** of 12 KB, fonts **109.4 KB** of 120 KB. Licences: 0 shipped packages. |
| `pnpm build && pnpm exec playwright test` (Windows; run 4 times) | Each run: **199 passed, 0 failed, 29 skipped, 0 flaky.** The skips are the 27 visual tests (Linux-only by design, D-064), Firefox's touch-phone test (no mobile emulation) and WebKit's focus-indicator test (WebKit does not Tab to links). |
| CI at HEAD (`46869146277`) | **Green**: check on Node 24 and 26, audit and licences, browser tests **226 passed, 2 skipped**. |
| Gallery regenerated (`node scripts/build-gallery.mjs`) | Byte-identical to the committed `demo/index.html`. |
| Hostile-title probe (5 titles with `<img onerror>`, `</dialog><script>`, quotes and brackets, `%E0%A4%A`, U+202E; nested page; deep link to each id; 3 engines) | No injected element, no CSP violation, no console error. Titles and "Back to …" labels are shown as text. Malformed `#page=%E0%A4%A` opens nothing and throws nothing. |

## Findings

| ID | Severity | Area | Finding | Evidence | Recommendation | Status |
|----|----------|------|---------|----------|----------------|--------|
| A2-01 | Minor | Cards (FR-30, FR-31) | If a reader selects text in a card and releases the mouse over the backdrop, the whole card stack closes. The `click` event then targets the dialog (the common ancestor), which the backdrop handler treats as a backdrop click. | `cards.ts:419-421`. Probe: press on the card paragraph, drag to (5, 5) and release. Open dialogs afterwards: Chromium **0**, WebKit **0**, Firefox 1. | Close only when both `pointerdown` and `click` hit the dialog element itself, or test whether the point lies outside the card's rect on both events. Add a test. | Done (D-076a) |
| A2-02 | Minor | Accessibility (WCAG 2.5.8, D-021, FR-33) | On a linked tree item that also has children, a pointer user can expand or collapse it only through the chevron, because a click on the label opens the card. The chevron is **20 × 20 px** at every width and pointer type. The design system specifies a 24 px target (44 px on touch). The touch-target test measures row height only. | `base.css` `.dl-disclosure { width: 20px; height: 20px }`; `tree.ts:158`; `design-system.md:112`; `card-mobile.spec.ts:108-112`. Probe at 390 px (nested-pages 4.7): chevron `[20, 20]`, row 43.8 px. | Give the chevron a 24 px hit area (44 px under `pointer: coarse`), for example padding on the SVG or a wrapper. Extend the target-size test to every pointer target, including the chevron. | Done (D-076b) |
| A2-03 | Minor | Robustness (FR-93 intent) | With JavaScript, `.dl-js dl-page { display: none }` hides every card page as soon as the runtime adds `dl-js`, whether or not the page was moved into its template. If `holdCardPage` throws, the upgrader logs the error and says the element "keeps its static markup", but that markup is hidden and no card can open, so the content is lost. D-067 records a WebKit crash in exactly this code path during development. | `base.css:181-183`; `index.ts:13`; `elements.ts:44-45`, `:94-98`; `lazy.ts:159-160`. | Hide only pages that were held (e.g. `.dl-js dl-page[data-dl-ready]`, or a class set by `holdCardPage` after success). Add a fault-injection browser test. | Done (D-076c) |
| A2-04 | Minor | Cards (FR-31, FR-93 parity) | Outside a card, an in-page link to a card page (`#<page-id>`) does nothing with JavaScript. The URL changes, but the target is `display: none` and no card opens. Without JavaScript the same link works. Only the card body intercepts such links, and the tree's fallback (`location.hash = id`) has the same dead end. | `cards.ts:404-410` (handler on the card body only); `tree.ts:150`. Probe (3 engines): after clicking an injected `<a href="#aqa-7517_4-7-…">`, the hash is set, open dialogs = 0 and the target's display is `none`. | Handle `#<card-page-id>` at document level: on click, and on `hashchange` and at load for plain ids. Open the card as `#page=` does, or rewrite such links to `#page=`. Add a fixture with a prose link to a page. | Done (D-076d) |
| A2-05 | Minor | Requirements and decisions (D-066, D-070) | Two Must acceptance criteria were narrowed by Claude-owned decisions, and neither the requirements nor the traceability status reflects this. D-066 reads FR-21's "exactly 1 interactive control" as "one item that opens a page": every tree item is now focusable by arrow keys. That reading is sound: it is the WAI-ARIA tree pattern that FR-23 itself requires. D-070 drops "Back closes it" for a card opened from a `#page=` load. The browser history intervention is real, and the probe confirms that Back then leaves the page. But `traceability.md:42` marks FR-32 ✓, and the test checks Esc instead of Back. | `requirements.md` FR-21, FR-32 (unchanged); `decision-log.md` D-066, D-070 ("Claude"); `card-deeplink.spec.ts:70-82`; `requirements.md:3` still says "draft for Gate 1". | Ask the user to ratify both at the gate. Then amend the FR-21 and FR-32 acceptance criteria, and mark FR-32 as met with deviation D-070. A possible improvement for D-070: push the card's entry on the reader's first interaction inside the deep-linked card, so that Back would then close it. | Done: ratified (D-074) |
| A2-06 | Minor | Process (A1-11 recurring) | Three of the 14 M2 pushes went red in CI, and each was fixed by a follow-up commit: `f9c7657` 3.3.4 (WebKit swipe, then fix `a9b2a35`), `62fb912` 3.3.5 (WebKit axe contrast mid-fade, then fix `2f3ca8d`), `8c8534c` A1 follow-ups (visual baselines, then fix `1c45017`, which has no WBS ID). Each package commit passed `pnpm check`, but that command runs no browser tests, and the visual baselines cannot run on the Windows development machine. So any layout change is first checked after push. A1-11 has no recorded answer. | `gh run list`: runs `46862066204`, `46865594717`, `46867880203` (failed e2e job only); `gh run view --job 143393649809 / 143406000910 / 143413950537`. No D-entry answers A1-11. | Ask the user to decide A1-11 now. Run `pnpm e2e` (non-visual) before each push. Run the visual workflow on a branch before merging any change that touches layout or the gallery. | Done: rule decided (D-075) |
| A2-07 | Minor | M1 follow-ups | The M1 follow-up table says A1-15 to A1-21 were "carried into the relevant packages", but no WBS row, risk entry or other document tracks them. A1-16 (bidi controls in titles) was in M2's reach, because the runtime now shows titles in card headings and "Back to …" labels, and nothing was done. The hostile-input risk proposed at M1 (A1-05) was not added to `risks.md`. | `grep "A1-1[5-9]\|A1-2[01]"` finds only the audit itself. Probe: the card title and Back label contain U+202E unchanged. `packages/core/package.json` still exports `./src/index.ts` (A1-19). | Add each note to the WBS package that owns it (e.g. A1-15 to 7.1.x, A1-16 to 4.1.2 or 8.2.1, A1-19 to 8.3.2) and add the risk. Consider `<bdi>` around runtime-shown titles. | Done (D-076e–g, R-19, WBS notes) |
| A2-08 | Minor | Docs (DoD item 11) | Some traceability rows are stale or mixed. The NFR-02 row gives "runtime JS 0.7 KB, CSS 1.8 KB" (actual: 5.3 and 2.9). The FR-90 row lists `e2e/visual/token-override.spec.ts`, which does not exist, beside ✓ items. The NFR-12 row claims visual tests at 320, 768 and 1280 px, but only 320 and 1280 exist. | `traceability.md:80`, `:90`, `:100`; `e2e/visual/gallery.spec.ts`. | Refresh at the gate. Mark planned parts of a row as planned, with their package. | Done |
| A2-09 | Note | Accessibility evidence | The tree structure (row as `treeitem` owning a sibling `group` through `aria-owns`, D-066) passes axe, but no screen reader has checked it. `aria-owns` support has historically been weak in VoiceOver. Swipe-to-dismiss is tested only with mouse events, not touch input. | `tree.ts:100-107`; NFR-05 plans screen-reader checks only at M5 and M7; `card-mobile.spec.ts:63-89`. | Run a short NVDA and VoiceOver check of the tree and card before M4 changes the default tree (FR-25). Add a touch-emulated swipe test (`hasTouch`, `page.touchscreen`, or dispatched pointer events with `pointerType: 'touch'`). | Open |
| A2-10 | Note | Robustness | `decodeURIComponent(row.hash.slice(1))` is unguarded. A throw midway through `setUpRow` would leave a half-upgraded tree: some rows with tree roles, the rest without. Core ids are `[a-z0-9-]`, so this is unreachable today; host post-processing could reach it. Separately, the `typeof document` guard in `index.ts` cannot help: `cards.ts:25` (`matchMedia`) and `class … extends HTMLElement` run at import, before the guard. | `tree.ts:90`; `index.ts:12`; `cards.ts:25`; `elements.ts:48`. | Reuse the guarded `targetOf`/`pageFromHash` style. Read `matchMedia` lazily. | Open |
| A2-11 | Note | Accessibility (focus trap) | The card replaces the browser's Tab order with its own list. `FOCUSABLE` misses `iframe`, `[contenteditable]` and `audio`/`video[controls]`. It includes natively focusable elements that have `tabindex="-1"`, and every `summary`, not only the first in a `details`. That is fine for today's content, but diagram and animation controls arrive in M4 and M5. | `cards.ts:26-27`, `:431-450`. | Filter by `el.tabIndex >= 0` and add a test card with mixed focusable content before M4. | Open |
| A2-12 | Note | History edge case | A multi-step Forward (`history.go(2)`) into a stack rebuilds only the top card: the stack is `[inner]` with no Back control. Closing then rewrites the outer card's entry to the bare URL. Nothing breaks, but history then holds a duplicate plain entry. | Probe P5 (3 engines): after `go(-2)` then `go(2)`, the card shows the inner page with Back hidden; Esc lands with the hash empty. `cards.ts:166-168`, `:189-199`. | Accept and document it, or rebuild the stack from `history.state` (store the stack in the state object on push). | Open |
| A2-13 | Note | Print (FR-92, 4.3.1) | Printing with a card open puts the page's content into its section while the dialog copy still exists, so ids are duplicated (`…-title` twice). Pagination is unaffected: a Chromium PDF had 21 pages with and without an open card, and `beforeprint` fired. | Probe P3 (3 engines): 2 elements with the title id. `cards.ts:84-91`. | Empty the dialog body during print, or check this in 4.3.1's print test. | Open |
| A2-14 | Note | Security (bundle guard) | The bundle guard's patterns miss `outerHTML =`, `createContextualFragment`, `setHTMLUnsafe`/`parseHTMLUnsafe`, `DOMParser` and `srcdoc`. The ESLint style rule only catches a literal `'style'` argument. The guard's unit test proves only the `eval` and import rules. The current runtime uses none of these sinks. | `scripts/build-runtime.mjs:12-17`; `eslint.config` selectors; `packages/core/test/runtime/bundle.test.ts`. | Extend both lists, and add one fixture per pattern, before M4 and M5 add DOM-heavy code. | Open |
| A2-15 | Note | Performance (NFR-04) | The runtime is deferred, so card pages render inline until it runs and are then hidden (layout shift on long documents). Every card page is copied into its template eagerly at `DOMContentLoaded`. No load or click-to-card figure exists yet. | `index.html` `<script … defer>`; `elements.ts:84-92`; `base.css:181`. | Measure CLS and TBT on the stress document in M4's smoke test (NFR-04 b and c). | Open |
| A2-16 | Note | Test reliability | CI retries once, which hid 2 flaky passes: `cards.spec.ts:82` in the 3.3.2 run (an Esc-then-Enter race, later fixed in D-071) and `tree.spec.ts:127` in the 3.3.3 run. The typeahead part of the second test depends on the wall-clock 500 ms buffer. | Runs `46846968043` and `46859380333` ("1 flaky"); `tree.ts:209-211`; `tree.spec.ts:168-173`. | Make the typeahead timeout injectable (or use Playwright's clock) and report flaky counts in the gate report. | Open |
| A2-17 | Note | Plan (D-069) | D-069 is a sound, user-owned decision, honestly recorded: FR-25 is added, the outline stays as `layout=outline` and the no-JS form, and the build is deferred to 5.4.3. When the default changes, the FR-21 to FR-24 tests (which use default-layout fixtures, including the reference sample's "1 of 15") will silently change subject. | `requirements.md` FR-25; `wbs.md` 5.4.3; `tree.spec.ts`, `tree-responsive.spec.ts`. | In 5.4.3, add `layout=outline` to the outline fixtures (or duplicate them) and rewrite FR-21's criterion for the chart. | Open |

## Requirements

| Req | Status | Evidence (test that proves it) |
|-----|--------|-------------------------------|
| FR-12 (rendering) | Met | `inline-pages.spec.ts`: duplicate inline with and without JS; the first page opens as a card. |
| FR-13 (rendering) | Met | `inline-pages.spec.ts`: collapsed by default, keyboard toggle, opens for printing (event-driven). |
| FR-21 | Met (under D-066) | `tree.spec.ts:45` (15 items, 1 with `aria-haspopup`, no links or buttons), `:68` (click, Enter, Space), `cards.spec.ts` (opens the card). Needs ratification (A2-05). |
| FR-22 | Met | `tree.spec.ts:94-125` (default depth 2, `open=1`, `open=all`, click toggle). |
| FR-23 | Met | `tree.spec.ts:127` visits all 14 items of the first deep-tree, Home/End/Left/Right, typeahead, opens a page; `:62` single tab stop; axe in `gallery.spec.ts` (both themes). |
| FR-24 | Met | `tree-responsive.spec.ts` (320 px: wraps, scrolls inside, no page scroll); Linux visual baselines at 320 and 1280 px. |
| FR-25 | Deferred (D-069, user) | Planned in 5.4.3 (M4). |
| FR-30 | Met | `cards.spec.ts` (modal, focus on title, Tab and Alt+Tab trapped, Esc, Close, backdrop, focus returns, axe in both themes); `card-layout.spec.ts` (FLIP from the node; exit transition in Chromium only, D-072; none under reduced motion). Defect A2-01. |
| FR-31 | Met | `card-stack.spec.ts` (open A then B, Back to A with focus on the link, Close and Esc close the stack, keyboard path, axe). Defect A2-04 outside cards. |
| FR-32 | Partly (D-070) | `card-deeplink.spec.ts` (load, unknown slug, Back/Forward, Back down the stack, typed fragment); slug stability in `link/pages.test.ts`. Back after a deep-link load leaves the page by design (A2-05). |
| FR-33 | Partly | `card-mobile.spec.ts` (full-height sheet, Close and Back ≥ 44 px, swipe with mouse, tree rows ≥ 44 px on touch). The chevron is 20 px (A2-02); no touch-input swipe (A2-09). |
| FR-34 | Met | `card-layout.spec.ts` (72ch prose, up to 960 px wide, header in view after scrolling); visual `card-long-scrolled`. |
| FR-35 | Met | `cards.spec.ts:27` (section empty; content only in the `<template>`; no live `dl-diagram`). |
| FR-90 (3.1.1 part) | Met | `pnpm lint:colours` (self-tested). The token-override visual test is planned in 4.1.2 (A2-08). |
| FR-91 | Met | `color-scheme.spec.ts` (3 engines); `styles.test.ts`. |
| FR-93 (trees) | Met | `tree.spec.ts:191` (JS off: fully expanded, anchors jump to the page section). |
| NFR-01 | Met | Harness guard on every test; self-test in `harness.spec.ts`. |
| NFR-02 | Met | `check-size.mjs` after a fresh build: 5.3 KB JS and 2.9 KB CSS gzipped. |
| NFR-03 | Met | `build-runtime.mjs` allows only `src/runtime/`; 0 shipped dependencies. Guard gaps in A2-14. |
| NFR-05 (M2 scope) | Partly | axe WCAG 2.2 AA on the gallery (light and dark) and on open, stacked and sheet cards. Screen readers are planned for M5 (A2-09); target gap A2-02. |
| NFR-06 (runtime) | Met | ESLint sink rules, the bundle guard, the strict CSP meta on the gallery, and the CSP guard in every test. My hostile-title probe found nothing. |
| NFR-07 | Met | CI runs Chromium, Firefox and WebKit. |
| NFR-10 | Met | `check-dead-exports.mjs` with a self-test, in `pnpm check`. |
| NFR-12 | Partly | 320 and 1280 px only; 768 px is still planned (A2-08). |

**Security notes (checked and fine).**
- The runtime creates every element through the DOM, and author text only ever goes through `textContent`, `append(string)` or `setAttribute` on non-URL, non-event attributes.
- The CSSOM custom properties `--dl-drag` and `--dl-from` are built only from numbers the runtime computes. Setting them with `style.setProperty` is allowed under `style-src 'self'`, and the CSP guard confirms this in three engines. I judge it sound.
- `CSS.escape` is used in every selector built from an id (`cards.ts:183`, `:257`, `:322`). `#page=` ids are looked up in a `Map` before any selector is built. `decodeURIComponent` is guarded in `cards.ts`, but not in `tree.ts` (A2-10).

## Definition of Done by package

| Package | Tests | Docs (CHANGELOG, decisions, traceability) | Accessibility | Demo sample | Commit |
|---------|-------|-------------------------------------------|---------------|-------------|--------|
| 3.1.1 | ✓ | ✓ (D-062) | contrast ✓ | gallery styling | 1, green |
| 3.1.2 | ✓ lazy, bundle | ✓ (D-063) | n/a | gallery runtime | 1, green |
| 3.1.3 | ✓ self-tests | ✓ (D-064) | axe harness ✓ | n/a | 1, green |
| 3.2.1 | ✓ | ✓ (D-065) | ✓ | aqa-7517 | 1, green |
| 3.2.2 + 3.2.3 | ✓ | ✓ (D-066, joint commit recorded) | ✓ | deep-tree | 1 joint, green |
| 3.2.4 | ✓ + visual | ✓ | ✓ | deep-tree | 1, green |
| 3.3.1 | ✓ | ✓ (D-067) | ✓ | aqa-7517 | 1, green |
| 3.3.2 | ✓ | ✓ (D-068) | ✓ | nested-pages | 1, green (1 flaky) |
| 3.3.3 | ✓ | ✓ (D-070; AC narrowed, A2-05) | ✓ | nested-pages | 1, green (1 flaky) |
| 3.3.4 | ✓ | ✓ (D-071) | ✓ except A2-02 | viewport | **2** (first red) |
| 3.3.5 | ✓ | ✓ (D-072) | ✓ | long-page | **2** (first red) |
| 3.3.6 | ✓ | ✓ (D-073) | ✓ | duplicate, orphan | 1, green |

## M1 follow-ups (A1-09 to A1-21)

| ID | Status at M2 | Evidence |
|----|--------------|----------|
| A1-09 | Done | Fixtures `deep-tree`, `diagram-edge-cases`, `animation-edge-cases`, `front-matter-and-attributes`, `long-page` are in `demo/fixtures/` and the gallery. |
| A1-10 | Done | `test/snapshots.test.ts` checks the AST and HTML of all 10 fixtures, each compiled twice; diagnostics snapshots for all 10. |
| A1-11 | **Open: user decision still needed** | It recurred 3 times in M2 (A2-06). |
| A1-12 | Done | axe runs in `e2e/gallery.spec.ts` (both themes) and on every card state; the harness proves it fails on a deliberate violation. |
| A1-13 | Done | `scripts/check-dead-exports.mjs` with a self-test, in `pnpm check`: "none". |
| A1-14 | Mostly done | `requirements.md` status line still stale (A2-05), plus the traceability rows in A2-08. |
| A1-15 | Not tracked | ADR 005 is unchanged; no package names it (A2-07). |
| A1-16 | Not done, not tracked | U+202E reaches the card title and Back label (A2-07). |
| A1-17 | Not tracked | No depth cap (A2-07). Acceptable as a note. |
| A1-18 | Done in practice | The runtime uses `CSS.escape` and `[id="…"]`, and the gallery's digit-leading ids work. No lint rule or test guards it. |
| A1-19 | Not done | `exports` still points to `./src/index.ts`. Due at 8.3.2, but untracked (A2-07). |
| A1-20, A1-21 | Not yet due | M6 and M5 respectively; untracked (A2-07). |

## Strengths worth keeping

- **Clean security posture in the runtime.** There are no HTML strings anywhere. A layered guard (ESLint, the bundle scan, and the CSP and console guard in every browser test) makes regressions loud.
- **A strong harness.** Every test fails on CSP violations, off-origin requests or console errors. axe runs on settled states in both themes, and the harness proves itself on deliberate violations.
- **History as the single source of truth for cards.** The races found during development (Esc then Enter, close then reopen, a late `close` event) are fixed and documented. My probes of fast close-and-reopen and multi-step Back found no broken state.
- **Honest decision records.** D-066 to D-073 explain each deviation with its evidence (browser behaviour, axe findings), including the corrected D-071 note.
- **Small and lazy.** The runtime is 5.3 KB gzipped against a 30 KB budget. Card content stays in inert templates, and the WebKit crash workaround (`importNode`) is documented.

## Remediation (2026-12-03, after the gate)

The user approved the gate and ratified D-066 and D-070 (D-074), and decided the commit rule (D-075). Fixes, before M3:

| ID | Fix | Test |
|----|-----|------|
| A2-01 | The backdrop closes the card only when the press and the release are both outside the card's box. | `cards.spec.ts`: a selection dragged onto the backdrop keeps the card open; a real backdrop click still closes it. |
| A2-02 | Chevron target 24 × 24 px (44 × 44 px under `pointer: coarse`), without moving the desktop layout. | `tree.spec.ts`, `card-mobile.spec.ts`: box size, and the chevron is hit at its centre and corners; a corner tap toggles without opening the card. |
| A2-03 | Only pages marked `data-dl-held` are hidden. | `cards.spec.ts`: with `importNode` failing, the page shows inline and the tree falls back to the in-page jump. |
| A2-04 | Document-level handling of `#<id>` links, and plain `#<id>` fragments at load and on navigation, for card pages. | `cards.spec.ts`: prose link opens the card and focus returns to it; a plain `#<id>` load opens the card. |
| A2-07 | A1-16: DL0306 removes bidi controls from titles. A1-18: test bans `#id` selectors in the runtime. A1-15, A1-19, A1-20, A1-21 noted on WBS 7.1.1, 8.3.2, 7.2.1, 6.3.1. A1-17 accepted. Hostile-input risk R-19 added. | `test/parse/tree.test.ts`, `test/source-hygiene.test.ts`. |
| A2-08 | Traceability rows for NFR-02, FR-90 and NFR-12 refreshed; planned parts name their package. `requirements.md` status line updated (A1-14). | — |

