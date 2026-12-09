# M7 audit: hardening and release (WBS 8.4.1)

- **Milestone:** M7 (WBS 8.1.1, 8.1.2, 8.2.1, 8.2.2, 8.3.1, 8.3.2), the work done between the M6 gate and M7 (M6 remediation `f4e7723`; D-119 gallery styles `5652385`; FR-94 diagram styles `d091a8d`, `c7f018c`), and the whole of v1 for release readiness
- **Date:** 2026-12-09
- **Auditor:** independent subagent, no build context
- **Commit audited:** `1b35d3e` (HEAD of `main`). The working tree was clean before the audit. Every probe lived in the session scratchpad (`p1`–`p3`, `guide`, `se`, `packs`, `ci`, `scripts`, `logs`); nothing was written in the repository apart from this file. `pnpm build`, `pnpm gallery`, `pnpm perf` and Playwright rewrote only ignored output (`dist/`, `packages/*/dist/`, `e2e/.out/`, `test-results/`); `git status` afterwards shows only this file. A directory junction made inside a scratch output folder for the preview-server probe was removed by the probe.

## Method

1. Read `CLAUDE.md`, the brief (§1 locked decisions, §7 auditing, §8 gallery), `docs/requirements.md` (every FR and NFR), `docs/wbs.md` (§8.0 and the Definition of Done), `docs/traceability.md`, `docs/decision-log.md` (D-106 to D-126), `docs/risks.md`, `docs/performance.md`, `docs/audits/M7-manual-checks.md`, the M1–M6 audits (their findings and follow-up tables) and `CHANGELOG.md`.
2. Read the code and tests in scope: `packages/cli/src/` (`main.ts`, `host.ts`, `sanitize.ts`, `site.ts`, `page.ts`, `watch.ts`, `dev.ts`), `packages/core/src/compile.ts` (placeholder split), `packages/core/src/runtime/` (DOM sinks, hash handling), the pre-start block of `packages/core/styles/base.css`, `packages/core/src/render/blocks.ts`, the four `package.json` files, `scripts/pack-smoke.mjs`, `scripts/build-cli.mjs`, `.github/workflows/ci.yml` and `pages.yml`; tests `packages/core/test/robustness/xss-corpus.ts`, `e2e/xss-positions.spec.ts`, `e2e/perf/stress.spec.ts`.
3. Ran `pnpm check`, `pnpm build`, `pnpm gallery` then `git diff --stat`, the full Playwright suite, `pnpm perf`, `pnpm pack:smoke`, `pnpm audit --audit-level high`, and `pnpm pack` of the four packages into the scratchpad. Read CI with `gh run list --limit 30`, `gh run view` and `gh run download -n nfr-04-figures` for the five M7 runs; `gh api repos/wsc34/dialect/pages` (GET).
4. Probes (all in the scratchpad):
   - **H1**, `--allow-html` against the CLI's placeholder split: raw `<p>` elements whose only text looks like a block placeholder, with `onclick`, `onmouseover`, `style` and `ID` attributes; then the output in Chromium with its CSP and with the CSP removed.
   - **S1**, site mode with hostile names: a file named `a"><img src=x onerror=alert(1)>.md`, a heading with an `<img onerror>`, links with `"`, `&`, a title, a page title `<script>…`, `for=` holding a tag, built with `--dev`; and an SVG image holding a `<script>`, opened directly in Chromium from a static server.
   - **S2**, M6 remediation on Windows: a directory junction to a folder outside the input, links in other letter case and with `%2F`, `-o ERR.MD` over `err.md`, `-o IN` over `in`.
   - **W1**, the `--watch --site` preview server: a junction made inside its root after the build, `../`, `%2e%2e`, `..%5c`, a drive path, `%00`, a foreign `Host`, `localhost`, `POST`.
   - **P1**, packaging: the packed manifests and file lists; the packed core installed into an empty folder and `import '@dialect-md/core/dialect.js'` plus `dialect.css` bundled with esbuild.
   - **D1**, the docs: the README's example and every example of `docs/guide.md` built with the CLI (tree, outline, page with table, diagram with `title=`, animation with `~>` and `set`, flow diagram, quoted names, reserved syntax, a `for=` typo, front matter, `www.` and bare-domain links, task lists); the `#page=` slug the guide quotes.
   - **N1**, the stress document's real counts, and the soundness of each NFR-04 measurement.

Severity scale, as before: **Critical** (fix before the gate closes), **Major** (fix before release), **Minor** (fix soon after), **Note** (record or watch). Every finding is **Open**: this audit changes no code.

## Verdict

**Pass with conditions. Not yet releasable.**

M7 did what it set out to do. The performance suite measures every NFR-04 figure on a stress document with the exact counts (300 nodes, 60 pages, 30 diagrams, 30 animations), and every budget passes with a wide margin in CI and locally. The layout-shift fix took CLS from 0.197 to 0.042 in CI without touching the no-JS or print output. The XSS corpus covers every syntax position the core has, in both CLI output modes and three engines, and found two real bugs (U+2028 in the scanner, a WebKit crash). The M6 remediation holds: junctions are skipped, the overwrite guard compares files by identity, and the preview server refuses everything I sent outside its root. `pnpm check`, the full browser suite, `pnpm perf`, `pnpm pack:smoke` and `pnpm audit` are all green, the developer harness rebuilds byte for byte, and CI has been green on every push since the M6 gate.

Three Major findings stand between this commit and a release:

- **`--allow-html` can be bypassed** by a raw `<p>` whose text looks like the core's block placeholder: the CLI then skips the sanitiser for it, and its event handlers, `style` and `id` reach the page. The CSP stops it running in both output modes; with the CSP removed, the handler runs (A7-01).
- **Bundlers drop the runtime.** `@dialect-md/core` declares `"sideEffects": false`, so `import '@dialect-md/core/dialect.js'`, which the core README offers "for bundlers", is silently removed: the page gets no interactivity (A7-02).
- **Site mode publishes author SVG files as they are.** An SVG holding a script, opened directly, runs on the site's origin, where the pages' CSP does not apply (A7-03).

Two Minor findings: documentation that promises more than the evidence shows (A7-04), and drift in the traceability matrix, requirements and risk register (A7-05). Seven Notes.

The manual screen-reader, Safari and iPhone checks (`docs/audits/M7-manual-checks.md`) are not done. NFR-05 and NFR-07 require them in this audit, so the release also waits for them.

| Severity | Count |
|----------|------:|
| Critical | 0 |
| Major | 3 |
| Minor | 2 |
| Note | 7 |

## What was run

| Check | Result |
|-------|--------|
| `pnpm check` | **Exit 0.** Typecheck, ESLint, lint-rule proofs, colour lint, dead exports, Prettier, API reference and docs links (`check:docs`), Vitest **47 files, 783 tests** (718 at M6), no type errors. One expected esbuild warning, from the bundle guard's own `uses-eval.ts` fixture. Sizes: runtime JS **12.3 KB** of 30 KB gzipped, CSS **5.4 KB** of 12 KB (5.0 at M6: blueprint style and pre-start rules), system-fonts CSS **5.2 KB** of 12 KB, fonts **99.2 KB** of 120 KB. Licences: **106 shipped packages** (MIT, ISC, PSF-2.0, BSD-2-Clause, BSD-3-Clause), 242 in all; notices: 22 CLI packages and 3 fonts, `LICENSE` copies match. |
| `pnpm build` | Exit 0. CSS 26,499 bytes (system fonts 25,844), runtime 16 modules, 39,100 bytes; CLI bundle; gallery "5 samples and 8 edge cases → `dist/gallery/` … style notebook". |
| `pnpm gallery`, then `git diff --stat` | "24 fixtures → `demo/index.html`". **No diff**, and `git status` clean. |
| `pnpm exec playwright test --reporter=line` (Windows) | **684 passed, 0 failed, 81 skipped** (3.8 min), first run. The skips are the Linux-only visual tests (D-064) and engine-specific skips. |
| `pnpm perf` | **3 passed** (20.4 s). Build 237 ms, LCP 176 ms, TBT 0 ms, CLS 0.049, click to card 43 ms (runs 43, 20, 26), INP 64 ms, median 59.9 fps, longest task animating 0 ms, 1 of 15 diagrams and 1 of 30 animations started on load. |
| `pnpm pack:smoke` | Exit 0: "core, markdown-it and remark render the reference sample; runtime files resolve"; "dialect 0.0.0 built out.html"; "a strict TypeScript consumer type-checks". |
| `pnpm audit --audit-level high` | "No known vulnerabilities found". |
| CI since the M6 gate (`gh run list --limit 30`) | `CI` on `main`: M6 remediation `48295658891`, D-119 `48298034289`, FR-94 `48312506354`, 8.1.1 `48318205926`, 8.1.2 `48323124570`, 8.2.1 `48350592275`, 8.2.2 `48353833808`, 8.3.1 `48358330192`: **all green**, one run per push, no red or cancelled run. No "flaky" line in the browser job logs of the five M7 runs (CI retries once). `Visual baselines` for FR-94 green. `Pages`: skipped until `DEPLOY_PAGES` was set, then **success** after every green CI run (`48300380005` … `48362067016`); `gh api …/pages` gives `build_type: workflow`, `https_enforced: true`. HEAD's run `48362114854` (8.3.2): **green**, but with **1 flaky** test: `[webkit] tree-chart.spec.ts:146` "moves with a glide, but instantly under reduced motion" failed (`document.getAnimations().length` was 0, expected > 0) and passed on retry (A7-12); 749 passed, 15 skipped; `pnpm perf` 3 passed. |
| CI NFR-04 figures (`nfr-04-figures` artifacts) | 8.1.1: CLS **0.197**, LCP 616 ms (before the fix). 8.1.2: CLS 0.040, LCP 208. 8.2.1: CLS 0.042, LCP 196, INP 56, click 52. 8.2.2: CLS 0.042, LCP 208, TBT 33, INP 56, click 46. 8.3.1: build 198 ms, LCP 212, TBT 9, CLS 0.042, click 42, INP 112, 59.9 fps, 0 ms task. 8.3.2 (HEAD): build 258 ms, LCP 300, TBT 57, CLS 0.040, click 47, INP 112, 59.9 fps, 0 ms task. Every gated figure within budget in every run. |
| H1: `--allow-html` placeholder bypass | `<p onclick="alert(1)" style="position:fixed;inset:0" title=x>dlblockmarker0</p>`, the same with `onmouseover` across a line break, and `<P ID=evil>dlblockmarkerqq3</P>` all reach the page **unchanged**; exit 0, no diagnostic. Chromium with the page's CSP: no dialog, `position: static`, 3 CSP violations reported. With the CSP removed: the click raises `alert("1")`, and the paragraph is `position: fixed` over the page (A7-01). |
| S1: hostile names and SVG | File name, `<title>`, heading and `--dev` panel all escaped; no `<img` or `<script>` in any page. Link `sub/c.md?a=1&b=2#f` rewritten with `&amp;` kept; a link title with `"` escaped. `evil.svg` copied **byte-identical**; opened directly on the static server, Chromium raised `alert("127.0.0.1")` (A7-03). The `--dev` panel shows the diagnostics' code marks as raw backticks (A7-09). |
| S2: M6 fixes | Junction `in/linkdir → ../secret` skipped ("built 2 pages", no `linkdir` in the output). `SUB/B.MD` left as written with the warning line; `sub%2Fb.md` left alone; `sub/b.md` rewritten. `-o ERR.MD`: "the output would overwrite the input", exit 2, `err.md` unchanged. `-o IN`: "the output folder would be the input folder", exit 2. |
| W1: preview server | `/a.html` 200; a junction made inside the root after the build, `/jx/private.md`: **403**; `/../…` and `/%2e%2e/…` 404 inside the root; `/..%5c…` 403; `/C:%5cWindows%5cwin.ini` 404; `/%00` 403; `Host: evil.example:<port>` 421; `localhost:<port>` 200; `POST` 405. |
| P1: packaging | Tarballs: core 250 KB, CLI 180 KB, adapters 3–4 KB. Packed manifests: `exports` point at `dist` with `types` first; `private: true`, `0.0.0`, as D-126 intends. The CLI's dependencies are only `markdown-it` and `sanitize-html`; the adapters depend on `@dialect-md/core` `0.0.0` and declare their hosts as peers. Bundling `import '@dialect-md/core/dialect.js'` with esbuild: **`Ignoring this import because … was marked as having no side effects`**, output JS 49 bytes, runtime gone (A7-02). |
| D1: docs examples | README example: built, 0 diagnostics. Guide examples: built; the only diagnostics are the deliberate ones (DL0409 for `at`, DL0502 "no diagram with id "cpu1"" with "did you mean "cpu"?", exactly as the guide shows). The guide's slug `4-7-computer-organisation-and-architecture` is the one built. `www.example.com` linked, `example.com` left as text, task lists and strikethrough rendered. `box Mem[3]` gives DL0414, not DL0410: the grammar reserves `name[index]` for endpoints only (`grammar-diagram.md:102`), which is what the guide means, though it does not say where. |
| N1: stress document | `e2e/.out/perf/stress.md`: 30 diagram fences, 30 animation fences, 60 page openers, 300 tree lines. Single-file output 589,050 bytes. |

## Findings

| ID | Severity | Area | Finding | Evidence | Recommendation | Status |
|----|----------|------|---------|----------|----------------|--------|
| A7-01 | **Major** | CLI `--allow-html` (FR-07, NFR-06, D-112, A6-03) | **The sanitiser can be skipped.** A6-03's fix sanitises each stretch of prose between the core's placeholders, and leaves the placeholders themselves alone. It finds them with its own pattern, `/<p(?:\s[^>]*)?>\s*dlblockmarker(?:q*)\d+\s*<\/p>/i`, which matches any spelling of the token and any attributes. The core picks a token that is **not** in the source (`dlblockmarker`, then `…q`, `…qq`), so an author's own `<p onclick=… style=… id=…>dlblockmarker0</p>` is never one of the core's placeholders, but the CLI still treats it as one and passes it through unsanitised. Event handlers, `style` and `id` (so DOM clobbering of Dialect's ids, such as a card's `-title`) all survive. Both CLI output modes carry a CSP that blocks inline handlers and style attributes, so nothing runs in a page as built; but NFR-06 says the output has no inline handlers or `style`, FR-07 says the sanitiser removes them, and a host that embeds the body without the CSP runs them. | Probe H1: three placeholder-shaped paragraphs survive verbatim; Chromium, CSP removed: `alert("1")` on click and a full-screen `position: fixed` overlay. `packages/cli/src/host.ts:190-195` (`PLACEHOLDER`, `sanitizeEach`); `packages/core/src/compile.ts:357-363` (`placeholderToken`). `options.test.ts` has no case with a placeholder-shaped paragraph. | Split only at the core's real placeholders: have the core pass the token it chose to the host (for example through `renderBlocks`' arguments or a host hook), or sanitise the whole stretch including the placeholder paragraph and match the token exactly (`<p>TOKEN\d+</p>`, no attributes, case-sensitive). Add H1's three cases, and a placeholder spelt with entities, to `options.test.ts` and to the 60-vector corpus. | Open |
| A7-02 | **Major** | Packaging (WBS 8.3.2, D-126) | **Bundlers silently drop the runtime.** `packages/core/package.json` sets `"sideEffects": false` for the whole package, including `dist/runtime/dialect.js`, a script whose only purpose is its side effect (defining the custom elements). The core README says the runtime and stylesheet "are also exported … for bundlers". esbuild, Rollup and webpack all honour the flag and drop a side-effect-only import; webpack also drops CSS imports under it. A reader who follows the README gets a page with no interactivity and no error. `pack:smoke` only resolves the paths, so it cannot see this. | Probe P1: esbuild warns "Ignoring this import because … was marked as having no side effects"; the bundle is 49 bytes and contains no runtime. `packages/core/package.json:29`; `packages/core/README.md:27`. | Declare the side effects: `"sideEffects": ["./dist/runtime/dialect.js", "*.css"]`. Add a bundler step to `pack:smoke` (esbuild is already a dev dependency) that imports `@dialect-md/core/dialect.js` and checks the bundle defines `dl-tree`. | Open |
| A7-03 | **Major** | CLI site mode, preview server (FR-85, NFR-06, D-111) | **Author SVG files are published as they are.** Site mode copies every `.svg` under the input into the site byte for byte (D-111 lists it as an image). An SVG is a document: opened directly (a link to it, or its URL typed), its `<script>` runs on the site's origin, and the pages' CSP does not apply because it is a `<meta>` in each HTML page, not a header. On GitHub Pages that origin is shared by every project page of the account. D-111 copies only images "so nothing private is published by accident"; SVG is the one image type that can carry script. The preview server serves the same file from `127.0.0.1:<port>` without a CSP. As `<img>`, SVG never runs script, so authors lose nothing if it is cleaned. | Probe S1: `evil.svg` (`<svg><script>alert(document.domain)</script></svg>`) copied identical (`cmp`); Chromium on the static server raised `alert("127.0.0.1")`. `packages/cli/src/site.ts:13` (`IMAGE` includes `svg`), `main.ts:273-277` (`cpSync`), `watch.ts:59` (served as `image/svg+xml`, no CSP). | Either stop copying `.svg` (and say so with a warning line), or copy it only if it holds no `<script>`, `on*` attribute, `<foreignObject>` or `javascript:` URL, refusing the build otherwise. In the preview server, send `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; img-src data:` with every non-HTML response. Document the rule in the CLI README and D-111. Add a test. | Open |
| A7-04 | Minor | Docs (NFR-14, WBS 8.3.1) | **Docs promise more than the evidence.** **(a)** `README.md:64` says Dialect is "screen-reader tested"; no screen-reader pass has been recorded in any audit (deferred from M5 by D-107; the M7 script is not done). **(b)** `packages/cli/README.md:25` says `--allow-html` "removes … event handlers, styles"; A7-01 shows it does not always. **(c)** `packages/core/README.md:27` offers the runtime "for bundlers"; A7-02 shows that path fails. **(d)** The core README says that without the runtime "the page still shows everything"; with the stylesheet loaded and no runtime, tree levels and card pages are hidden for the first 4 s (A7-10). | The files and lines given; probes H1, P1. | Say "screen-reader tested" only after the manual pass, and record its result. Fix (b) and (c) with A7-01 and A7-02. Add "after up to 4 s" to (d), or change the safeguard. | Open |
| A7-05 | Minor | Plan and traceability (DoD items 8 and 11; A6-07 again) | **Drift.** **(a)** The FR-06 row names `e2e/raw-html-escaped.spec.ts`, which does not exist; FR-06's Playwright check is really `e2e/xss-positions.spec.ts` (payload 1 in prose, default mode). **(b)** The NFR-05 and NFR-07 rows mark "`audit:M5` screen reader ✓" and "`audit:M5` Safari/iOS ✓", but the M5 audit deferred both (A5-04, D-107); neither has been done. **(c)** FR-94's work package is given as "D-120": it has no WBS entry, and `requirements.md:3`'s status line does not mention FR-94. **(d)** `risks.md:3` still says "reviewed at the M1 gate"; R-15 (performance) is not updated with 8.1.1's measured figures, and R-05 (XSS) not with 8.2.1. | `docs/traceability.md` FR-06, NFR-05, NFR-07, FR-94 rows; a script that checked every file path in the matrix (only `raw-html-escaped.spec.ts` is missing; the rest are relative names); `docs/audits/M5-audit.md` A5-04. | Refresh at the gate. A check in `check-docs.mjs` that every path in the matrix exists would have caught (a). | Open |
| A7-06 | Note | Release steps (WBS 8.4.2, D-126) | What must change at release, so 8.4.2 does not miss it: **(a)** remove `"private": true` and set one version (1.0.0) in all four packages; the adapters' `workspace:*` becomes that exact version when packed. **(b)** The CLI's `--version` is baked in at build time (`build-cli.mjs` `define`), so rebuild after the version bump and before packing. **(c)** Scoped packages publish as restricted unless told otherwise: add `"access": "public"` to each `publishConfig`, or pass `--access public`; `npm publish --dry-run` does not catch this. **(d)** `CHANGELOG.md` has only `[Unreleased]`; it needs a `[1.0.0] - <date>` section and a compare link. **(e)** The licence holder line ("wsc34 and the Dialect contributors") awaits the user (D-126). | `packages/*/package.json`; `scripts/build-cli.mjs:15`, `:29`; `CHANGELOG.md:5`. | Put (a)–(e) in 8.4.2's checklist; run `pack:smoke` on the bumped version. | Open |
| A7-07 | Note | Packaging details (NFR-13) | **(a)** The core tarball ships 32 compiled runtime modules and their declarations (`dist/runtime/*.js`, `*.d.ts` other than the bundle, 116 KB) that nothing imports and `exports` does not expose. **(b)** `@dialect-md/markdown-it`'s declarations import types from `markdown-it`, which has none of its own; TypeScript users need `@types/markdown-it`, which no manifest mentions (`pack:smoke` type-checks with `--skipLibCheck`). **(c)** The packed CLI lists its build-time `devDependencies` (`@dialect-md/core 0.0.0` etc.); harmless, as they are not installed. | Probe P1 (tarball listing; `cat … \| wc -c` = 115,816 bytes); `packages/markdown-it/dist/index.d.ts:20`; `scripts/pack-smoke.mjs` (`--skipLibCheck`). | (a) Compile the runtime modules out of `dist` (they are bundled), or exclude them in `files`. (b) Add `@types/markdown-it` as an optional peer dependency (`peerDependenciesMeta`), or say so in the README. (c) No action. | Open |
| A7-08 | Note | Performance measurement (NFR-04, D-121) | The suite is sound in its counts, its 4× throttling, its isolation (its own project, one worker, after the other tests) and its CLS window. Two figures are weaker than they look. **(a)** Frame rate is the median `requestAnimationFrame` interval on the main thread in headless Chromium, which ticks at 60 Hz whether or not anything moves; tokens move with the Web Animations API, largely off the main thread. Every run, before and after every change, reads 59.9 fps: this figure cannot fail. The long-task half of (d) is the meaningful part. **(b)** Click to card stops inside the first `requestAnimationFrame` callback after the dialog has content, which is before that frame's style, layout and paint, so it undercounts. Both have a wide margin (43–57 ms against 100 ms). | `e2e/perf/stress.spec.ts:185`, `:251-259`; CI artifacts (59.9 fps in all five runs). | (a) Also record dropped frames from the compositor (`PerformanceObserver` on `long-animation-frame` already covers the main thread; Chromium's tracing `DroppedFrame` events or a short `page.screencast` could cover the rest), or state the figure's limit in `performance.md`. (b) Resolve after a second `requestAnimationFrame` (or a `setTimeout(0)` inside the first), which lands after the paint. | Open |
| A7-09 | Note | CLI `--dev` (FR-17) | The panel shows the catalogue's code marks as raw backticks ("animation has no \`for=\`"), where stderr turns them into quotes (`format.ts`). Escaped and safe; only untidy. | Probe S1, the panel's `<li>` lines. `packages/cli/src/dev.ts`. | Render `` `x` `` as `<code>x</code>` (escaped), or reuse the formatter's quoting. | Open |
| A7-10 | Note | Pre-start shape (D-122, FR-93) | With scripting on and the runtime absent or blocked (a host page that loads `dialect.css` but not `dialect.js`, or a runtime refused by the host's CSP), tree levels below the first and every card page are hidden for 4 s, until the `dl-reveal` animation shows them. D-122 records this as the safeguard; it is a trade against CLS, and `prestart.spec.ts` covers it. It is worth saying in the integration docs (A7-04 d). | `packages/core/styles/base.css:446-500`. | Document it in the core and adapter READMEs. | Open |
| A7-11 | Note | Process (D-075, D-083; D-118, D-119, D-120) | Two pieces of work since the M6 gate sit outside the WBS: the gallery styles (`5652385`, "D-119:") and the diagram styles (`d091a8d`, `c7f018c`, "FR-94:"). Both were asked for by the user and are recorded in decisions, requirements and tests, but the commits carry no WBS ID and the plan has no package for them. D-119 leaves the gallery style "Notebook … until the user chooses": that choice is still open. | `git log --oneline f4e7723..HEAD`; `docs/wbs.md` (no FR-94); D-119. | Add a WBS line for FR-94 (and the gallery styles) at the gate; ask the user to choose a gallery style or confirm Notebook. | Open |
| A7-12 | Note | Test reliability (FR-25, A2-16) | **A flaky WebKit test at HEAD.** `tree-chart.spec.ts:146` clicks a chart node and at once asserts that `document.getAnimations().length > 0`. In CI's WebKit the glide had either not started or already ended when it looked, so it read 0; the retry passed. CI retries once, so this shows only as "1 flaky". The test races the animation it checks; it says nothing wrong about the chart. | CI run `48362114854`, browser job: "✘ [webkit] … moves with a glide … Expected: > 0, Received: 0", then "✓ … (retry #1)". | Wait for the animation deterministically (listen for the glide's `animationstart`/WAAPI `ready`, or check `getAnimations({ subtree: true })` on the chart inside `expect.poll`), and keep it out of the release run's flakes. | Open |

## Requirements

Status at `1b35d3e`. "Met" means the acceptance criteria hold and the tests named pass in this audit's run (Vitest and Playwright, three engines) and in CI.

| Req | P | Status | Evidence (test that proves it) |
|-----|---|--------|-------------------------------|
| FR-01 | M | Met | `markdown-it.test.ts` (own examples, 500 generated documents); `remark.test.ts`; `cli.test.ts` (`www.` links, task lists). D1: `www.example.com` linked, `example.com` text. |
| FR-02 | M | Met | `scan.test.ts`, `parse/document.test.ts` (reference sample, nested pages), `snapshots.test.ts`. |
| FR-03 | M | Met | `attributes.test.ts`, `parse/diagram.test.ts`, `parse/animation.test.ts`. D1: `title=`, `name=`, `layout=`, `open=` accepted. |
| FR-04 | M | Met | `cli/test/degradation.test.ts`; `gallery-site.spec.ts`; GitHub (M6 audit, G1) and Obsidian (the user, D-118). |
| FR-05 | S | Met | `attributes.test.ts`, `compile.test.ts`, `theme-forced.spec.ts`. |
| FR-06 | M | Met (traceability names a missing file, A7-05 a) | `compile.test.ts`; `e2e/xss-positions.spec.ts` (`<script>`, `<img onerror>`, `<a href="javascript:">` in prose, default mode, nothing runs with the CSP removed, three engines). |
| FR-07 | S | **Not met in full** (A7-01) | `options.test.ts` with the 60-vector corpus; `cli-options.spec.ts`. A placeholder-shaped paragraph skips the sanitiser (H1). |
| FR-10–FR-14 | M | Met | `link/pages.test.ts`, `link/duplicates-orphans.test.ts`, `link/animations.test.ts`, `inline-pages.spec.ts`. D1: DL0502 with its suggestion. |
| FR-15 | M | Met | `format.test.ts`, `diagnostics.test.ts` (catalogue in sync with `docs/spec/diagnostics.md`). |
| FR-16 | M | Met | `cli.test.ts`, `options.test.ts`. S2: exit 2 with one line for both overwrite guards. |
| FR-17 | S | Met (A7-09 cosmetic) | `options.test.ts`, `cli-options.spec.ts` (keyboard, axe). S1: panel escaped. |
| FR-18 | M | Met | `fault-injection.test.ts`, `fuzz.test.ts`, `scan.differential.test.ts`. A layout failure is still silent (A4-10, carried). |
| FR-20–FR-25 | M | Met | `parse/tree.test.ts`, `tree.spec.ts`, `tree-responsive.spec.ts`, `tree-chart.spec.ts`, visual baselines (CI). |
| FR-30–FR-35 | M | Met | `cards.spec.ts`, `card-stack.spec.ts`, `card-deeplink.spec.ts`, `card-mobile.spec.ts`, `card-layout.spec.ts`, `a11y-platform.spec.ts` (real touch swipe, Chromium). |
| FR-40 | M | Met | `render/tables.test.ts`, `tables.spec.ts`, visual `tables-*`. |
| FR-50–FR-53 | M, S | Met | `parse/diagram.test.ts`, `diagram/graph.test.ts`, `place.test.ts`, `bus.test.ts`, `flow.test.ts`, `diagram.spec.ts`, `diagram-metrics.spec.ts`, golden SVG. |
| FR-54 | C | Reserved syntax only, as planned | `parse/diagram.test.ts` (DL0408, DL0409). D1: DL0409. |
| FR-55–FR-59 | M | Met | `render/diagram.test.ts`, `diagram.spec.ts`, `labels.test.ts`, `lazy-diagrams.spec.ts`; FR-59 on the stress document: `perf/stress.spec.ts` (e). |
| FR-60–FR-66 | M | Met | `parse/animation.test.ts`, `animation/state.test.ts`, `route.test.ts`, `timeline.test.ts`, `animation-player.spec.ts`, `animation-timing.spec.ts`, `animation-controls.spec.ts`, `animation-tabs.spec.ts`. |
| FR-67 | S | Met | `animation-speed.spec.ts`. |
| FR-68–FR-70 | M | Met | `animation-live-region.spec.ts`, `animation-reduced-motion.spec.ts`, `animation-offscreen.spec.ts`. |
| FR-71 | S | Met | `timeline.test.ts`, `runtime/bundle.test.ts`. |
| FR-72, FR-73 | M | Met | `value-extensibility.test-d.ts`; visual mid-step, `pnpm contrast`. |
| FR-80 | M | Met | `check-lint-rules.mjs` (boundary); `docs/api.md` generated and checked by `check:docs`. |
| FR-81 | M | Met | `markdown-it.test.ts`; `pack:smoke` renders the reference sample from the packed package. |
| FR-82 | S | Met | `remark.test.ts`; `pack:smoke`. |
| FR-83 | W | Not in v1 | — |
| FR-84 | M | Met | `cli-single-file.spec.ts`, `cli.test.ts`; H1: the hash CSP blocked the bypassed handler. |
| FR-85 | M | Met, with A7-03 | `cli-site.spec.ts`, `cli.test.ts`; S2 (junctions skipped, case and `%2F` links). SVG files published unchecked (A7-03). |
| FR-86 | S | Met | `cli-watch.spec.ts`, `watch.test.ts`; W1. |
| FR-87 | M | Met | `fonts.test.ts`, `fonts.spec.ts`, `cli.test.ts`, `cli-single-file.spec.ts`; OFL texts in both tarballs (P1). |
| FR-88 | M | Met | `gallery-site.spec.ts` (three engines); deployed by `pages.yml` after green CI (`Pages` successes since D-118; `gh api …/pages`: workflow build). Gallery style choice open (A7-11). |
| FR-90, FR-91 | M | Met | `token-override.spec.ts`, `styles.test.ts`, `pnpm lint:colours`, `color-scheme.spec.ts`. |
| FR-92 | S | Met | `print.spec.ts`, `animation-static.spec.ts` (PDF text in Chromium). |
| FR-93 | M | Met | `no-js.spec.ts`, `tree.spec.ts`, `animation-static.spec.ts`; `prestart.spec.ts` (no-JS unchanged by D-122). |
| FR-94 | S | Met | `attributes.test.ts`, `compile.test.ts`, `styles.test.ts`, `options.test.ts`, `diagram-style.spec.ts`, visual baselines, `pnpm contrast`. D1: front matter `diagram-style: blueprint` accepted. |
| NFR-01 | M | Met | Harness guard on every browser test; `cli-single-file.spec.ts` (every request blocked). |
| NFR-02 | M | Met | 12.3 KB JS, 5.4 KB CSS, 5.2 KB system-fonts CSS, 99.2 KB fonts (`pnpm check:size`). |
| NFR-03 | M | Met | Core has no `dependencies`; `bundle.test.ts`; CLI build fails if third-party code is bundled; ADR 006. |
| NFR-04 | M | Met | `perf/stress.spec.ts` in CI on `ubuntu-latest`, every gated figure within budget in all five M7 runs (table above); CLS gated at 0.1 (D-122). Measurement limits: A7-08. |
| NFR-05 | M | **Automated half met; manual half outstanding** | axe WCAG 2.2 AA on every fixture, both themes, three engines (`gallery.spec.ts`, `gallery-site.spec.ts`); `a11y-platform.spec.ts`. The screen-reader record NFR-05 asks for in the M7 audit is not yet made (Manual checks A, B). |
| NFR-06 | M | **Not met in full** (A7-01, A7-03) | `xss-positions.test.ts` (22 payloads × every position), `xss-positions.spec.ts` (both modes, three engines, with and without CSP), `xss-vectors.ts`, lint rules, `pnpm audit` clean. H1 and S1 get script past the build. |
| NFR-07 | M | **Automated half met; manual half outstanding** | CI `e2e` in Chromium, Firefox and WebKit, green; real Safari and iOS not yet checked (Manual checks B, C). |
| NFR-08 | M | Met | `fuzz.test.ts` (10,000 documents). |
| NFR-09 | M | Met | `snapshots.test.ts`; `pnpm gallery` byte-identical. |
| NFR-10 | M | Met | typecheck, ESLint, dead exports, boundary rule, all in `pnpm check`. |
| NFR-11 | M | Met | CI on Node 24 and 26. |
| NFR-12 | M | Met | Visual baselines at 320, 768, 1280 px (CI). |
| NFR-13 | M | Met | `check-licences.mjs`, `build-notices.mjs --check`, `THIRD_PARTY_NOTICES.md` in the repository and in the core and CLI tarballs, `LICENSE` in all four; `pack:smoke`. |
| NFR-14 | M | Met, with A7-04 | `check-docs.mjs` (every Must FR referenced, links resolve); guide, diagnostics reference, API, theming, CLI README, CHANGELOG. D1: every example builds as described. |
| NFR-15 | M | Met (earlier gates) | `docs/design/review/M3/`, `M4/`, `M5/`. |

**Security notes (checked and fine).**
- Every placement of the 22 payloads in every syntax position is escaped in the HTML and inert in three engines, with the CSP removed and with it (the suite passed in this audit's run).
- Hostile file names (`"`, `<`, `>`) become escaped `<title>` text; the `--dev` panel escapes file names and messages.
- The runtime writes author text only through `textContent` and attributes; ids go through `CSS.escape`; `#page=` fragments decode safely and open only known pages (`cards.ts:584-603`).
- The single-file CSP is hash-based with `default-src 'none'`; the site CSP is `'self'` only; the watch copy adds only `'self'` and `connect-src 'self'`. In H1 the CSP did stop the bypassed handler and style.
- The preview server: loopback only, `Host` check, method check, root containment by real path (W1).

## Earlier findings follow-up

Every finding from M1–M6 that an audit or its remediation left open, carried, deferred or with the user.

| ID | Earlier status | Status at M7 | Evidence |
|----|----------------|--------------|----------|
| A1-11 | For the user (commit rule) | **Closed** | Decided by D-075 and D-083; M7 kept one commit per package. |
| A1-15 to A1-21 | Carried into packages | **Closed** | A1-15 (the `use`-time guard, five spellings since A6-08), A1-16 (DL0306), A1-17 (accepted), A1-18, A1-19 (`exports` to `dist` with types: P1), A1-20 (`cli.test.ts`), A1-21 (D-105). |
| A2-09 | Swipe tested with a mouse; no screen-reader check of `aria-owns` | **Partly closed** | Real touch swipe in Chromium (`a11y-platform.spec.ts`, D-124). Screen-reader half: Manual checks A8, A9, B1. |
| A2-15 | Layout shift and eager holding of card pages | **Closed** | CLS 0.197 → 0.042 in CI (D-122); `prestart.spec.ts`; `perf` (e) checks no card is built on load. |
| A2-16 | CI retry hides flakes | **Recurred once** | No flaky test in the first five M7 CI runs; one at HEAD (A7-12). The typeahead clock was fixed in 5.4.3. |
| A4-07 | `main` red during M4 | **Closed** | Every CI run since the M6 gate green; one flaky retry at HEAD (A7-12). |
| A4-08 | Label width margin (R-20) | **Watch** | `diagram-metrics.spec.ts` green in CI; R-20 open. |
| A4-09 | A diagram named three times | **Open (Note)** | `dist/gallery/aqa-7517.html`: `figure` with caption, `role="group"` `aria-labelledby` the name, `svg` `aria-label` the same text. To be judged in Manual check A6. |
| A4-10 | Layout failure silent | **Open (Note)** | `render/blocks.ts:224-236` still catches every layout exception with no diagnostic. |
| A4-11 | (a) a `nav` per tree chart; (b) connector contrast | (a) **Open (Note)**; (b) **Closed** (DR4-02, D-107) | `runtime/chart.ts:49` (`createElement('nav')`). |
| A5-04 | Screen-reader and Safari/iOS passes moved to M7 | **Open: with the user** | `docs/audits/M7-manual-checks.md` written; not done. |
| A5-09 | Accepted | Accepted | ADR 004. |
| A5-10 | Desktop Firefox with a screen reader | **Open: with the user** | The M7 script says "Firefox or Chrome" (A); A5-10 needs Firefox. |
| A6-01 | Fixed (site); server half fixed in 8.2.1 | **Verified fixed** | S2 (junction skipped), W1 (junction in the root → 403). |
| A6-02 | Fixed | **Verified fixed** | S2 (`-o ERR.MD`, `-o IN` refused). |
| A6-03 | Fixed | **Fixed, but the fix has a gap** | Unclosed tags no longer wrap blocks (`options.test.ts`); the placeholder match lets author paragraphs skip the sanitiser (A7-01). |
| A6-04 | Fixed | **Verified fixed** | D1. |
| A6-05 | Fixed | **Verified fixed** | S1: the panel names the file relative to the input. |
| A6-07 | Fixed | **Fixed, then drifted again** | A7-05. |
| A6-08, A6-09 | Fixed | **Verified fixed** (by test) | `markdown-it.test.ts`, `remark.test.ts` green. |
| A6-10 | Fixed | **Verified fixed** | `pages.yml`: `workflow_run` of CI, `conclusion == 'success'`, `event == 'push'`, `ref: head_sha`, `persist-credentials: false`; Pages runs only after green CI. |
| A6-11 | To M7 (8.2.1) | **Verified fixed** | S2: case-only link warning, `%2F` left alone; `outputClash` in `site.ts:65-80`; images served in single-file preview (`watch.ts:169`). |
| A6-12 | Answered (D-118) | **Open: with the user** | The gallery style choice (D-119), A7-11. |
| DR4-02, ⇄, ✓/✗, DL0415 | Open design questions | **Closed** | D-107. |

## Definition of Done by package

| Package | Tests | Docs (CHANGELOG, decisions, traceability) | Accessibility | Demo sample | Commits, CI |
|---------|-------|-------------------------------------------|---------------|-------------|-------------|
| M6 remediation | ✓ `cli.test.ts`, `options.test.ts`, `watch.test.ts`, adapter tests | ✓ D-118, CHANGELOG, M6 audit table | n/a | existing | 1; green |
| D-119 gallery styles | ✓ `gallery-site.spec.ts` in each style (three engines, axe) | ✓ D-119, CHANGELOG; no WBS line (A7-11) | ✓ axe, focusable source panel | `dist/gallery-styles/` | 1, no WBS ID; green |
| FR-94 diagram styles | ✓ unit, `diagram-style.spec.ts`, visual baselines, contrast | ✓ D-120, requirements FR-94; no WBS line, status line stale (A7-05 c) | ✓ contrast, forced colours | blueprint fixture | 2 (code, baselines), no WBS ID; green |
| 8.1.1 Performance suite | ✓ `perf/stress.spec.ts` | ✓ D-121, `performance.md`, CHANGELOG, traceability | n/a | stress document (generated, not in the gallery) | 1; green |
| 8.1.2 Performance fixes | ✓ `prestart.spec.ts` (three engines), perf gate on CLS | ✓ D-122, `performance.md`, CHANGELOG | ✓ no-JS and print unchanged; content shown on failure | existing | 1; green |
| 8.2.1 Security pass | ✓ `xss-positions.test.ts`, `xss-positions.spec.ts`, scanner differential, `cli.test.ts`, `watch.test.ts` (corpus misses `--allow-html` placeholders and SVG: A7-01, A7-03) | ✓ D-123, CHANGELOG, traceability | n/a | — | 1; green |
| 8.2.2 Accessibility pass (automated half) | ✓ `a11y-platform.spec.ts` | ✓ D-124, manual script; traceability overstates M5 (A7-05 b) | ✓ automated; manual outstanding | — | 1; green |
| 8.3.1 Documentation | ✓ `check-docs.mjs`, `build-api-docs.mjs --check` | ✓ D-125, guide, API, README; accuracy A7-04 | n/a | README and guide examples build (D1) | 1; green |
| 8.3.2 Licences and packaging | ✓ `pack:smoke`, `build-notices.mjs --check`, CLI third-party guard (no bundler test: A7-02) | ✓ D-126, notices, CHANGELOG | n/a | — | 1; green (one flaky WebKit test, A7-12) |

## Checked and found sound

- **NFR-04 suite.** Exact stress counts (N1); Chromium only, its own Playwright project, one worker, CPU 4× slower through CDP before navigation; LCP from the last entry; TBT from long tasks after FCP, cross-checked with long animation frames; CLS as the largest session window; INP from Event Timing; laziness checked against the viewport. Budgets are enforced by `expect`, and CI keeps the figures for 90 days.
- **Layout-shift fix (D-122).** CSS only, under `@media screen and (scripting: enabled)`, keyed on `data-dl-ready`/`data-dl-failed`, with a 4 s reveal when the runtime never starts; print and no-JS unchanged (`prestart.spec.ts`, `no-js.spec.ts`, `print.spec.ts` green).
- **U+2028 fixes (D-123).** The scanner's patterns use the `s` flag with a differential test against markdown-it; payload 22 (NUL, U+2028, U+202E) passes in WebKit.
- **M6 remediation.** All of A6-01 to A6-11 verified (table above), apart from A6-03's gap.
- **CLI behaviour.** One-line errors, exit codes 0/1/2, overwrite guards by file identity, site links rewritten only to built pages, `_dialect` reserved, case clashes refused.
- **Packaging basics.** `exports` with `types` first, `files` lists, `bin`, `engines` (Node 24+), MIT `LICENSE` in each package, OFL texts beside the fonts and inlined in single files, the CLI's runtime dependencies limited to `markdown-it` and `sanitize-html`, `pack:smoke` installing and using the four tarballs.
- **Docs.** The guide's examples build and behave as written (D1); the API reference is generated and checked; every Must FR is referenced.
- **CI and deployment.** Green on every push since the M6 gate; Pages deploys only after green CI, from the tested commit, without stored credentials.
- **Budgets and dependencies.** Runtime 12.3 of 30 KB with zero dependencies; `pnpm audit` clean; every shipped licence on the allowlist.

## Manual checks (to be completed by the user)

The script is `docs/audits/M7-manual-checks.md`, on the live gallery (https://wsc34.github.io/dialect/). None of it is done yet. NFR-05 and NFR-07 require these results in this audit before release.

- **A. NVDA with Firefox or Chrome (A1–A11).** Please use **Firefox** for at least A2–A8, to close A5-10. A6 also judges A4-09 (the diagram's name read three times), and A8–A9 the `aria-owns` tree (A2-09).
- **B. VoiceOver with Safari on a Mac (B1–B4)**, if a Mac is available.
- **C. Safari on an iPhone (C1–C9).**
- **Record:** the device, OS, browser and screen-reader versions, and ✓ or what happened for each step. Anything not as expected becomes a finding here (A7-13 onwards).
- **Choose a gallery style** (D-119: Notebook, Workbench or Showcase), or confirm Notebook (A7-11).

## Release readiness

**Recommendation: release after named fixes.** Do not publish `1b35d3e`.

v1's scope is complete: every Must and Should requirement has working code and a passing test, the budgets hold with room to spare, and the build, tests, packaging smoke test and audit are green locally and in CI. What blocks the release is narrow and cheap to fix:

1. **Fix the three Major findings**, each with a test:
   - A7-01: split only at the core's own placeholders under `--allow-html`.
   - A7-02: declare the runtime and stylesheets as side effects, and add a bundler check to `pack:smoke`.
   - A7-03: do not publish SVG files that can run script (or do not copy SVG), and send a CSP with the preview server's non-HTML files.
2. **Do the manual checks** above, and record them here. Fix, or record with a reason, anything they find.
3. **Correct the docs** (A7-04) and the traceability, requirements and risk register (A7-05).
4. **At release (WBS 8.4.2, after the user approves):** remove `"private": true` and set 1.0.0 in all four packages; rebuild so the CLI reports 1.0.0; add `"access": "public"` to each `publishConfig`; add the `[1.0.0]` section to the CHANGELOG; confirm the licence holder line; run `pnpm check`, `pnpm e2e`, `pnpm perf` and `pnpm pack:smoke` on the release commit; then `npm publish --dry-run` for each package and a tag (A7-06).

The Notes (A7-06 to A7-12; A7-06 belongs to the release step itself) can follow in v1.0.x.

## Remediation (after the gate, D-127, D-128)

| ID | Status | What was done |
|----|--------|---------------|
| A7-01 | Fixed | The CLI's placeholder pattern matches only the exact form the core renders, `<p>dlblockmarkerq…N</p>`: no attributes, no spaces, lower case (`packages/cli/src/host.ts`). Anything else, however it is spelt, goes through the sanitiser. Five new cases in `options.test.ts` (handlers, style and id; spaces; upper case; the `q` spelling; entities); two of them fail against the old pattern. |
| A7-02 | Fixed | `"sideEffects": ["./dist/runtime/dialect.js", "*.css"]`. `pnpm pack:smoke` now bundles `import '@dialect-md/core/dialect.js'` from the installed tarball with esbuild and fails unless the bundle defines the elements (52 KB). The core README says how to import both. |
| A7-03 | Fixed (the user chose cleaning, D-127) | Site mode passes every SVG through an allowlist of static drawing elements and attributes (`packages/cli/src/svg.ts`, `sanitize-html` in XML mode): scripts, `foreignObject`, links, animation, event handlers, outside `href`s and any `url(…)` leaving the file (also through CSS escapes or `@import`) are removed; a file with no SVG left is not copied, with a warning, and a cleaned one is named in a warning. The preview server sends `default-src 'none'; …; sandbox` and `nosniff` with every response that is not a page. Tests in `cli.test.ts` (20 vectors, the drawing kept) and `watch.test.ts`. CLI README updated. |
| A7-04 | Fixed | README: "screen-reader tested" replaced by what is checked automatically, until the manual pass is recorded. (b) and (c) are true again after A7-01 and A7-02; (d) the core README gives the 4-second safeguard. |
| A7-05 | Fixed | FR-06 names `e2e/xss-positions.spec.ts`; NFR-05 and NFR-07 say the M5 passes were deferred; FR-94 is marked as a post-M6 request without a WBS ID; the requirements and risk register status lines and R-05 and R-15 refreshed. `scripts/check-docs.mjs` now fails if a file the matrix names does not exist. |
| A7-06 | Carried to 8.4.2 | The release checklist. |
| A7-07 to A7-12 | Open (Notes) | Recorded; none blocks the release. A7-11's gallery style stays Notebook unless the user chooses otherwise. |
