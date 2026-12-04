# M5 audit: animation engine

- **Milestone:** M5 (WBS 6.1.1, 6.1.2, 6.1.3, DR4-01, 6.2.1, 6.2.2, 6.2.3, 6.2.4, 6.2.5, 6.2.6, 6.2.7, 6.3.1, 6.3.2), plus the M4 remediation (`82c5ffb`, `8b8bbaf`: A4-01 to A4-06, D-093)
- **Date:** 2026-12-04
- **Auditor:** independent subagent, no build context
- **Commit audited:** `6d6a54a` (HEAD of `main`). The working tree was clean before the audit. Every probe file was deleted afterwards (the spec in `e2e/`, the pages in `demo/`, and their `test-results/` folders). Near the end of the audit, uncommitted edits to `e2e/animation-offscreen.spec.ts` and `e2e/animation-reduced-motion.spec.ts` appeared in the working tree. The auditor did not make them and left them untouched; they appear to be work on A5-12. Apart from them, the only change is this file.

## Method

1. Read `CLAUDE.md`, the brief (§1 locked decisions), `docs/requirements.md` (FR-60 to FR-73, FR-92, FR-93, NFR-02, NFR-05, NFR-06, NFR-09), `docs/wbs.md` (§6.0, the dictionary and the Definition of Done), `docs/traceability.md`, `docs/decision-log.md` (D-093 to D-105), ADR 004 with its amendment, `docs/spec/grammar-animation.md`, `docs/design/design-system.md` (animation and controls), `docs/risks.md`, `CHANGELOG.md` and `docs/audits/M4-audit.md`.
2. Read the code in scope: `animation/state.ts`, `route.ts`, `timeline.ts`; `runtime/player.ts`, `controls.ts`, `animations.ts`, `badge.ts`, `icon.ts`, `elements.ts`, `cards.ts` (focus list), `index.ts`, `print.ts`; `render/blocks.ts` (animation and description); `styles/base.css` (tokens, controls, tabs, print and forced colours); `scripts/build-runtime.mjs`; the tests (`test/animation/*`, `test/runtime/bundle.test.ts`, `e2e/animation-*.spec.ts`, `e2e/visual/gallery.spec.ts`).
3. Ran `pnpm check`, `pnpm build`, `pnpm gallery` (then `git diff --stat`), the full Playwright suite, and the timing spec again with `--repeat-each 6`. Checked CI with `gh run list` and `gh run view --log-failed` on every red or cancelled run since the M4 gate.
4. Probes (all deleted afterwards):
   - **D1**, a Node script that compiles 21 animation sources through `compile` (built core, markdown-it host), twice each: HTML, `</dl-animation>`, `<script>` and `onerror` in element names, `name=`, captions and values; quote-breaking values; bidi and zero-width controls; 5,000-character values and captions; `__proto__`, `constructor` and `toString` as element names; transfers to the same element; `set`/`clear` sequences; empty steps; step-number gaps; unknown elements; one-way links; no route; bad `via`; empty-source signals; `{ … }` values; an undrawn diagram; two animations; missing and unknown `for=`; out-of-range `duration=`/`hold=`; entities; a two-route diamond. Checked for `style=`, event-handler attributes, live markup, the count of `</dl-animation>`, determinism and diagnostics.
   - **D2**, a scan of every token route in the gallery's `data-timeline` attributes for non-orthogonal segments.
   - **P1–P10**, a throwaway Playwright spec (three engines) on the gallery and on probe pages served from the gallery's origin under its strict CSP: D1's sources played to the end (P1); 250 seeded random clicks on Play, Back, Next, Reset, the drawing and Speed (P2); switching tabs mid-step (P3); reduced motion switched on mid-play (P4); an animation and its diagram on either side of a `:::page` (P5); 20 steps at the shortest pace, `duration=100ms hold=0s`, and 6 steps at the default (P6); 30 animated diagrams on one page (P7); announcements per step and the controls at 320 px (P8); forced colours (P9, Chromium); a PDF printed mid-step (P10, Chromium).

Severity scale, as before: **Critical** (must fix before the gate closes), **Major** (fix before the next milestone builds on it), **Minor** (fix during M6), **Note** (record or watch). Every finding is **Open**: this audit changes no code.

## Verdict

**Pass with conditions.**

The engine is careful work. The build does all routing and state, and the browser only replays the result: the bundle guard admits only `runtime/` code, and the bundle test checks that no routing code is present. Escaping held against every hostile source I tried. Author text reaches `data-timeline`, the step list, badges, captions and the live region as text only. There are no `style` attributes or event handlers, and output is byte-identical across builds. In three engines the player stayed consistent through 250 random control actions, tab switches mid-step, reduced motion switched on mid-play and printing mid-step. Each step gives one announcement, a hidden tab panel stays silent, the controls fit at 320 px with 44 px targets, and forced colours map tokens to system colours. `pnpm check` is green and the gallery reproduces byte for byte. CI at HEAD is red on two timing-sensitive WebKit tests (A5-12).

There is one Major finding. An animation in a `:::page` that is bound to a diagram outside the page adds a new, duplicate control group and tab to that diagram every time the card opens (A5-01). The minor conditions:

- **CI at HEAD is red**: two WebKit tests (FR-69, FR-70) failed on both attempts on the Linux runner. The run logs point to test timing, not the product (A5-12). The gate needs a green `main`;

- the step clock loses up to a frame per phase, which shows at short durations and makes the FR-65 test flaky (A5-02);
- generated captions use the author's step numbers, not the played order (A5-03);
- the manual screen-reader and Safari/iOS checks that NFR-05 and R-08 put in this audit have not been done (A5-04);
- the docs have drifted again in a few places (A5-05).

| Severity | Count |
|----------|------:|
| Critical | 0 |
| Major | 1 |
| Minor | 5 |
| Note | 6 |

## What was run

| Check | Result |
|-------|--------|
| `pnpm check` | **Exit 0.** Typecheck, ESLint, lint-rule proofs (9 cases), colour lint (54 files clean, 8 self-tests), dead exports (none), Prettier, Vitest **38 files, 474 tests**, no type errors. Sizes: runtime JS **11.9 KB** of 30 KB gzipped, CSS **4.9 KB** of 12 KB, system-fonts CSS **4.7 KB** of 12 KB, fonts **99.2 KB** of 120 KB. Licences: 0 shipped packages; 149 in all, all on the allowlist. |
| `pnpm build` | Runtime bundle: 16 modules, all under `packages/core/src/runtime/` (the guard in `build-runtime.mjs` fails on any other input). No `eval`, `new Function`, HTML-string sink or inline style. |
| `pnpm gallery`, then `git diff --stat` | 21 fixtures. **No diff**: byte-identical to the committed `demo/index.html`. |
| `pnpm exec playwright test` (Windows) | **504 passed, 1 failed, 68 skipped** (1.9 min). The failure: `[webkit] animation-timing.spec.ts:103` "duration= and hold= set the pace", a step measured at **845 ms against a limit of 840** (800 ms + 5 %). See A5-02. The skips are the Linux-only visual tests (D-064) and engine-specific skips. |
| `animation-timing.spec.ts --repeat-each 6` | 54 passed. The failure above appears only under the load of the full parallel suite. |
| CI at HEAD (`47315748814`, `6d6a54a`) | **Failure.** Check on Node 24 and 26 (474 tests) and audit and licences: green. Browser tests: **563 passed, 2 failed, 8 skipped** (11.1 min, against 7.5 min for `2112b30`). Both failures are WebKit and failed on both attempts: `animation-offscreen.spec.ts:19` ("Expected: 2, Received: 0" pills after scrolling back) and `animation-reduced-motion.spec.ts:36` ("Step 1 of 5" expected 500 ms into the step; the first poll already saw "Step 2 of 5", then 3 and 4 at the normal pace). See A5-12. |
| CI since the M4 gate | Push runs on `main`: `8b8bbaf` **failed** (stale `tree-chart-320` baseline in Chromium and Firefox after the A4-01 fixture change), `265a03d` cancelled by the next push, then green at `b547741`, `30568ac`, `c1d5ca4`, `e0e5be2`, `94c479d`, `d6fdd5d`, `2112b30`. The `Visual baselines` run for `a015238` (6.2.2) was cancelled; 6.2.2's baselines came in `d6fdd5d`, after 6.2.3 to 6.2.6 (A5-11). |
| D1: hostile and edge-case sources (21) | No throw. No `style` attribute, no event-handler attribute, no live `<script>`, `<img>`, `<b>` or `<u>`. Exactly one `</dl-animation>` per animation. Every output deterministic; each compiles in 0.3–4 ms. Diagnostics as specified: DL0501, DL0502, DL0503, DL0505, DL0506, DL0508, DL0510, DL0601, DL0603, DL0604, DL0605, DL0607, DL0102. |
| D2: route shapes | Three tokens in the `routing` sample have a diagonal segment where a route passes through an element (A5-09). |
| P1: hostile animations played (Chromium) | All 21 animations played to the end; the final badges match each timeline's last state, including `__proto__`, `constructor` and `toString` as keys. After everything ran: 0 `img`, 1 `script` (the runtime), 0 `b`/`u`, 0 `on…` attributes, 0 `style` attributes. The live region read `</p><script>alert(2)</script>` and `it's "quoted" &amp; <u>` as text. No CSP violation or console error. (Firefox and WebKit timed out in my probe's own waits, not in the product.) |
| P2: 250 random actions | Chromium and Firefox: after Reset, 0 pills, 0 rings, 0 running animations and the start badges; after Play at 2×, the final badges match the timeline and the count reads "Step 5 of 5". (WebKit timed out on the probe's 120 s budget.) |
| P3: tabs mid-step (3 engines) | Switching from Fetch to Execute mid-step leaves 0 pills, 0 rings and 0 running animations, and shows Execute's start (`PC = 1`, `CIR = LDA 5`). The Fetch panel's live region did not change while Execute played. Returning to Fetch shows its start and "4 steps". |
| P4: reduced motion mid-play (3 engines) | No pill from the next step; the final state matches the timeline. |
| P5: page boundaries (3 engines) | Opening the card three times gave the outer diagram 1, 2, then 3 control groups and 3 tabs (A5-01). |
| P6: pace | `duration=100ms hold=0s`, 20 steps: **113.2 ms per step in Chromium (+13.1 %)**, 113.7 ms in WebKit (+13.7 %), 100.5 ms in Firefox (+0.5 %). At the default 1,200 ms: +1.3 to +1.8 % in Chromium and WebKit, +0.4 % in Firefox (A5-02). |
| P7: 30 animated diagrams | Playing all 30 leaves 4 running, the ones in view; the rest paused off-screen at once. Frames: median 16.7 ms, worst 16.8 ms (Chromium); 16.0/30.0 ms (WebKit). `play()`'s promise never settles for a paused animation (A5-08). |
| P8: announcements and 320 px | Exactly four announcements for four steps, in order, in Chromium and WebKit. At 320 px there is no page scroll, and the controls wrap onto two rows with 44 px targets. In Firefox, Playwright's `evaluateAll` crashed the page every time (A5-10). |
| P9: forced colours (Chromium) | Token pill `rgb(0, 0, 0)` (`CanvasText`), its text `rgb(255, 255, 255)` (`Canvas`). |
| P10: PDF mid-step (Chromium) | After `page.pdf()`: 0 pills, "5 steps", the start badges `R1 = 3`, `R2 = 8`. |

## Findings

| ID | Severity | Area | Finding | Evidence | Recommendation | Status |
|----|----------|------|---------|----------|----------------|--------|
| A5-01 | **Major** | Runtime, cards (FR-61, FR-66, FR-70; WCAG 4.1.1/4.1.2) | **An animation and its diagram on either side of a `:::page` boundary misbehave.** (a) An animation inside a page, `for=` a diagram outside it: each time the card opens, the fresh copy of `<dl-animation>` upgrades, finds the outer diagram by id, and appends **another** control group to that figure. After the second opening a tab row appears with two identical "From the card" tabs, and the count grows by one per opening. The old entries are never removed. Their hosts are detached, every copy reuses the same element ids (`…-controls`, `…-tab`), and each adds a `beforeprint` listener and an IntersectionObserver. The card itself shows only the static step list. (b) A diagram inside a page, with its animation outside: the animation finds no drawn diagram (the page's content is in a template), so it shows the static list. The diagram in the card has no controls, because `DlDiagram.enhance` upgrades the outer `<dl-animation>` again and nothing happens. Neither case gives a diagnostic, and the binding pass accepts both. | Probe P5 (3 engines): `outer controls` = 1, 2, 3 after 3 openings, `tabs=3`, `card controls=0`; inner card `controls=0`. `elements.ts` `DlAnimation.enhance` (`getElementById(for)`), `animations.ts` `add` (no removal; `controls.root.id = host.id + '-controls'`) and the constructor (`window` `beforeprint` listener, IntersectionObserver never disconnected). | Either reject a cross-boundary binding at build time (an error that says to move the animation next to its diagram) or support it: bind to the copy of the diagram in the same card first, and remove an entry when its host disconnects. In every case, drop the entry, the `beforeprint` listener and the observer when the host or figure leaves the document. Add a test for each direction, and one that opens and closes a card with a diagram and an animation several times, checking ids are unique and there are no extra listeners. | Open |
| A5-12 | Minor | CI, browser tests (FR-69, FR-70; D-075) | **`main` is red at HEAD.** Two WebKit tests failed on both attempts on the Linux runner, which took 11.1 min against 7.5 min for the run before. The logs point to timing assumptions in the tests on a slow machine, not to the player. (a) `animation-reduced-motion.spec.ts:36` expects "Step 1 of 5" 500 ms into a 1,200 ms step, after several other awaits; the first poll already saw "Step 2 of 5", and later polls saw 3 and 4 at the normal pace. (b) `animation-offscreen.spec.ts:19` expects the two pills to be held after scrolling away. If the pause lands in the hold phase, the pills have already arrived and gone. Neither failed in my Windows run of the suite at HEAD. | Run `47315748814`, `--log-failed` (quoted under "What was run"); A5-02 (the same class of timing sensitivity). | Make both tests independent of the machine's pace: measure step lengths on the page's clock and check the held position, not the pills. Give the offscreen test a slower speed. Get `main` green before the gate closes. Uncommitted edits along these lines appeared in the working tree during the audit; they were not reviewed here. | Open |
| A5-02 | Minor | Player timing (FR-65, FR-67, R-03, ADR 004) | **The step clock drifts by up to one frame per phase.** `phase()` starts each phase at `document.timeline.currentTime` when the previous phase's `finished` promise resolves. That is the next frame after the true end, so each step loses up to about 16 ms, once for travel and once for the hold, even a 0 ms hold. At the default 1,200 ms the loss is 1–2 % (within FR-65's ±5 %). At the shortest allowed pace it is not: `duration=100ms hold=0s` runs at 113 ms per step in Chromium and WebKit (+13 %). Under load it already breaks the shipped test: the full local suite failed WebKit's 800 ms case at 845 ms. The speed test's limits (450–950 ms for 600 ms; 2,100–3,200 ms for 2,400 ms) are too loose to catch drift, though FR-67 says the timing test confirms the scaling. | P6 (figures in "What was run"); local full run (`animation-timing.spec.ts:110`, `Received: 845`, `Expected: <= 840`); `player.ts:287-301` (`phase`); `animation-speed.spec.ts:49-54`. | Chain phases on the shared clock: start each phase at the previous phase's exact end (`startTime + duration / playbackRate`), not the current frame. Skip a 0 ms hold. Then tighten the speed test to ±5 % and add a short-duration case (for example `duration=100ms hold=0s` over 10 steps) to `animation-timing.spec.ts`. | Open |
| A5-03 | Minor | Captions (FR-68, D-030; DL0505, DL0506) | **Generated captions use the author's step numbers.** The spec says to prefix "Step n:", and `applyStep` uses `step.number`. With a gap or a repeat (a warning, after which "the order of the lines decides"), the live region says "Step 5: 1 moves MAR → Mem" while the counter says "Step 2 of 3". | Probe D1 `gaps` (`1:`, `5:`, `3:`): captions "Step 1…", "Step 5…", "Step 3…"; `state.ts` (`caption ?? \`Step ${step.number}: …\``); `controls.ts` (`Step ${p.current} of ${p.length}`). | Number generated captions by position (index + 1), as the controls do, and state this in `grammar-animation.md` §2.5. | Open |
| A5-04 | Minor | Accessibility and engines (NFR-05, NFR-07, R-08) | **Manual checks due at M5 are not recorded.** NFR-05 asks for a screen-reader check (NVDA, plus VoiceOver if available) "recorded in the M5 and M7 audits". R-08 plans a manual iOS check at M5, and A4-08 asked for label fit to be part of it. An automated subagent cannot do either. M5's exit also needs screenshots (WBS §2); there is no `docs/design/review/M5/` yet. | `requirements.md` NFR-05; `risks.md` R-08; `wbs.md` §2 M5 row; `ls docs/design/review` gives `M3`, `M4`. | Before the gate closes: an NVDA pass over the reference card, `fetch-decode-execute.md` (tabs, controls, captions, values in the description) and the tree chart; a Safari/iOS pass over the player and label fit; append the results to this audit. Produce `docs/design/review/M5/` (mid-step frames in both themes, controls at 320 px, tabs, reduced motion, forced colours, print). | Open |
| A5-05 | Minor | Docs (DoD items 8 and 11) | Drift since the M4 refresh. **(a)** The traceability NFR-02 row still gives the M4 sizes (7.9 KB JS, 4.5 KB CSS); they are now 11.9 KB and 4.9 KB. Its status line says "updated at the M4 gate". **(b)** ADR 004's Decision still says the hold is an `endDelay` and that the `after` snapshot is written when every `finished` resolves; only the amendment below it corrects this. **(c)** `grammar-animation.md` is still "draft for Gate 3". It gives no step-numbering rule for captions (A5-03), and it does not say that a cross-page binding is unsupported (A5-01). **(d)** The `play()` comment says it "resolves when playback … is paused", but it does not (A5-08). | `traceability.md:3`, NFR-02 row; `adr/004-animation-technology.md` Decision; `grammar-animation.md:3`; `player.ts:129-132`. | Refresh at the gate. A4-05 suggested a check that the traceability size figures match `check-size.mjs`; that would have caught (a). | Open |
| A5-06 | Note | Print with several animations (FR-92, D-105) | The SVG in the HTML (no-JS, and print before the runtime starts) shows the first animation's `start:`. On print, the runtime resets the **active** animation, so with the second tab selected the printout shows the second animation's start state above both step lists. Both are start states and each list has its own "Start:" line, so this is defensible, but the result depends on which tab was open. | `blocks.ts` (`diagramStart`: first bound animation); `animations.ts` (`beforeprint` → `active.player.reset()`). | Decide which start state prints (the first animation's, to match no-JS, is simplest) and record it in D-105. | Open |
| A5-07 | Note | Static step list (FR-93) | The "Start:" line lists every `start:` assignment as written, including one for an element the diagram does not have, which the state machine drops (DL0503). The no-JS reader then sees a value the animation never uses. | D1 `unknown` (`start: Nope = 1, PC = 2`): DL0503, yet "Start: Nope = 1, PC = 2"; `blocks.ts` `renderAnimation` (`a.start.map(…)`). | Build the line from the timeline's `start` (with display names), as the step list builds "After:". | Open |
| A5-08 | Note | Player API (D-098) | `Player.play()` and `<dl-animation>.play()` return the loop's promise, which stays pending while paused, and forever if the animation is never resumed (off-screen, a closed card). `play()` while already playing resolves at once. The API is internal, but the comment promises otherwise (A5-05d). | P7: awaiting `play()` on 30 animations never settled once the off-screen 26 had paused. `player.ts:133-140`, `:209-232`. | Either resolve on pause, as documented, or document "resolves when playback ends or is reset", before the API is made public. | Open |
| A5-09 | Note | Token routes (ADR 004 "every route is orthogonal") | Where a route passes **through** an element, it joins one wire's end to the next wire's start with a straight line. The two ports are seldom aligned, so the pill crosses the box diagonally (8 px off in the `routing` sample, and corner to side in a diamond). The crossing is not counted in the route length that `TIE` compares. | D2: `routing` steps 1, 2 and 4, for example `[122,68] → [196,60]` across Router A; probe `ambiguous`: `[235,48] → [288,84]`. `route.ts` `make`/`join`. | Accept and record, or insert a corner (out of the entry port, along the box centre line, into the exit port) and include it in the length. | Open |
| A5-10 | Note | Test tooling, Firefox | In Playwright's Firefox, `locator(…).evaluateAll` scoped through `getByRole('tabpanel', …)` crashed the page every time (8 of 8 tries), after or without playing, at 320 and 1,280 px. The same query by CSS, `page.evaluate`, and every click and assertion in the suite did not. The crash is in the content process, so it may be a Juggler bug rather than the product. | Probe P8 variants (`Error: locator.evaluateAll: Page crashed`). | Check `fetch-decode-execute.md` in desktop Firefox with a screen reader during A5-04. If it reproduces outside Playwright, reduce it and report it upstream. | Open |
| A5-11 | Note | Process (D-075, D-083; A4-07 again) | **(a)** The A4-01 remediation (`82c5ffb`) changed `tree-chart.md`, so CI went red on the `tree-chart-320` baseline (`8b8bbaf`). The new baselines were committed as "WBS 6.1.1: visual baselines (gallery sections that moved)" (`b547741`), not under the remediation. **(b)** The `Visual baselines` run for 6.2.2 (`a015238`) was cancelled, and 6.2.2's baselines were committed (`d6fdd5d`) after 6.2.3, 6.2.4, 6.2.5 and 6.2.6. D-075 asks for them "before the next package starts". HEAD and every push since `b547741` are green. | `gh run list` (`47300563971` failed: "Expected an image 254px by 411px, received 254px by 412px", `tree-chart-320.png`; `47309833513` cancelled); `git log 291f233..HEAD`. | As A4-07: run the baselines workflow before pushing a change that moves a fixture, and commit baselines under the package that caused them. | Open |

## Requirements

| Req | Status | Evidence (test that proves it) |
|-----|--------|-------------------------------|
| FR-60 | Met (A5-03 for captions after gaps) | `parse/animation.test.ts`; `timeline.test.ts` (empty step: no tokens, state kept, "pause"). D1 `emptySteps` gives DL0508 ×2, the gaps give DL0505/DL0506, and the player holds an empty step for travel plus hold. |
| FR-61 | Met, with A5-01 | `animation-tabs.spec.ts`, `fetch-decode-execute.md`. P3: each plays from its own start; a hidden panel is silent. Cross-page bindings break (A5-01). |
| FR-62 | Met | `route.test.ts` (reference, network `via`, one-way, no route, `via` order, DL0604, drawn length, hop count, mesh, 200-run property), `routing.txt` snapshot. D1: DL0601, DL0603 ×2, DL0604 as expected. Route shapes: A5-09. |
| FR-63 | Met | `state.test.ts` (PC = 0, MAR = 0 after step 1; swap); `animation-player.spec.ts`. P1: final badges equal each timeline's last state in 21 cases. |
| FR-64 | Met | Reference sample: 1 info DL0606, Main Memory holds `0` (gallery summary, `state.test.ts`, `aqa-7517.txt`). |
| FR-65 | Met at the default pace; A5-02 | `animation-timing.spec.ts` (3 engines: arrivals within 17 ms; steps within ±5 % at 1,200 and 800 ms). Failed once under full-suite load in WebKit (845 ms); +13 % at the shortest allowed pace (P6). |
| FR-66 | Met | `animation-controls.spec.ts` (mouse, keyboard, `aria-disabled`, replay, card Tab loop). P2: 250 random actions in two engines leave a consistent state. |
| FR-67 | Met; test loose | `animation-speed.spec.ts` (one rate for every token mid-step; the next step keeps it). Scaling is checked only to −25 %/+58 % (A5-02). |
| FR-68 | Met, with A5-03 | `animation-live-region.spec.ts`; P8: one announcement per step, in order; P3: a hidden panel is silent; P1: hostile captions announced as text. |
| FR-69 | Met (its WebKit test is red in CI, A5-12) | `animation-reduced-motion.spec.ts`; P4: switched on mid-play, no pill from the next step, same final state. |
| FR-70 | Met (A5-01 leaks observers; its WebKit test is red in CI, A5-12) | `animation-offscreen.spec.ts` (scroll away, card close, reopen fresh); P7: off-screen animations pause at once. |
| FR-71 | Met | `bundle.test.ts` (no routing code); `build-runtime.mjs` admits only `runtime/` modules; `timeline.test.ts` (escaped, deterministic). |
| FR-72 | Met | `value-extensibility.test-d.ts`; values reach the state machine only through `displayText`. |
| FR-73 | Met | Visual `animation-mid-step-{light,dark}` (3 engines, Linux); `pnpm contrast` (token text 15.9:1 light, 14.6:1 dark); P9: forced colours map the pill to `CanvasText`/`Canvas`. |
| FR-92 (diagrams) | Met (A5-06) | `animation-static.spec.ts` (3 engines: start state on print, controls hidden, step list with values; Chromium PDF holds the steps); P10: printing mid-step resets to the start with no pill. |
| FR-93 (diagrams) | Met (A5-07) | `animation-static.spec.ts` (JavaScript off: start-state SVG with badges, name, start, steps with value and after-state, no controls); `no-js.spec.ts` over every fixture. An undrawn diagram keeps its lists and the animation keeps its static list (DL0415 probe). |
| NFR-02 | Met | 11.9 KB JS, 4.9 KB CSS, 99.2 KB fonts (traceability stale, A5-05). |
| NFR-05 (M5 scope) | Met in automation; manual pass outstanding (A5-04) | axe in the animation specs (both themes); keyboard and tabs tested; 44 px targets; 320 px (P8); forced colours (P9); reduced motion. |
| NFR-06 | Met | D1 and P1 (hostile names, captions, values and `name=` stay text under the strict CSP, with no style or event-handler attributes); the runtime builds DOM with `createElement(NS)`, `textContent` and `setAttribute` only; `CSS.escape` in selectors; own-key lookups (`Object.hasOwn`) for author keys. |
| NFR-09 | Met | D1: every source compiled twice gives identical bytes; the gallery reproduces byte for byte. |

**Security notes (checked and fine).**
- `data-timeline` is JSON, escaped with `attr()`. Captions, labels and element keys inside it are read with `JSON.parse` and only ever reach the page through `textContent` or `setAttribute`. `readTimeline` rejects anything but `v: 1` with a `steps` array, and the upgrader catches the error and leaves the static form.
- Element keys are author text. The player looks them up with `Object.hasOwn`/`Object.entries`, and finds elements with `[data-element="${CSS.escape(key)}"]`. `__proto__`, `constructor` and `toString` work as ordinary elements (P1).
- Token and badge positions are SVG attributes or WAAPI keyframes. Nothing sets `style`, and the bundle guard rejects `.style.cssText` and `setAttribute('style', …)`.

## M4 findings (A4-01 to A4-06)

| ID | Status at M5 | Evidence |
|----|--------------|----------|
| A4-01 | **Verified fixed** | `cards.ts` `reveal` asks the tree to start (`DlTree.reveal` → `upgradeNow`, `chart.reveal`). `card-deeplink.spec.ts:46` covers `tree-chart_registers` (depth 3), `tree-chart_software` (off-screen) and `nested-pages_4-7-1-…` (depth 2), passing in all three engines in my run. |
| A4-02 | **Verified fixed**, and extended by D-097 | `runtime/badge.ts` caps a badge at 48 px with "…" and a `<title>`; over-the-top lanes start a lane higher; top ports stay clear of the badge corner. The bus and flow property tests include badges at their widest, without exempting the element's own lines. The player draws badges with the same `badgeText` and `badgeWidth`. P1's 5,000-character value shows as a cut badge with its full value in the tooltip. |
| A4-03 | **Verified fixed** | `FOCUSABLE` plus the `el.tabIndex >= 0` filter (`cards.ts:549-550`); `tree-chart.md`'s Software page holds a chart; `tree-chart.spec.ts` checks one tab stop in a card. A2-11's whole list is in place, and the hidden tab panel's controls are skipped (`[hidden]`). |
| A4-04 | **Recorded** | D-093 confirms the narrowed §1 "Tree" rule and corrects D-069 and D-092's impact. |
| A4-05 | **Verified fixed**, then partly **drifted again** | `8b8bbaf` fixed (a) to (g). New drift since then: A5-05. |
| A4-06 | **Verified fixed** | `docs/design/review/M4/` (light, dark, 320 px, forced colours, print, no-JS) with `README.md`. DR4-01 decided (D-097); DR4-02 (chart line contrast) is still open with the user, as `CLAUDE.md` says. |

## Definition of Done by package

| Package | Tests | Docs (CHANGELOG, decisions, traceability) | Accessibility | Demo sample | Commits, CI |
|---------|-------|-------------------------------------------|---------------|-------------|-------------|
| M4 remediation | ✓ one per finding (`card-deeplink`, `tree-chart`, `bus`/`flow` badge properties) | ✓ D-093, CHANGELOG, design review M4 | ✓ | `tree-chart.md` extended | 2; red on a stale baseline, fixed under 6.1.1's label (A5-11) |
| 6.1.1 State model | ✓ `state.test.ts` (with a 300-run property) | ✓ D-094 | n/a | `animation-state.md` | 2 (code, baselines); green |
| 6.1.2 Routing | ✓ `route.test.ts`, `routing.txt` | ✓ D-095 | n/a | `routing.md` | 1; green |
| 6.1.3 Timeline | ✓ `timeline.test.ts`, bundle test | ✓ D-096 | n/a | existing | 1; green |
| DR4-01 | ✓ badge property tests, snapshots | ✓ D-097, CHANGELOG | n/a | `animation-state.md` | 1; green |
| 6.2.1 Player | ✓ `animation-player.spec.ts`, visual mid-step | ✓ D-098, ADR 004 amendment (Decision text stale, A5-05) | ✓ text alternative follows values | reference card | 3 (code, test fix, baselines); green |
| 6.2.2 Controls | ✓ `animation-controls.spec.ts` | ✓ D-099; A2-11 closed | ✓ keyboard, `aria-disabled`, 44 px, axe | reference card | 2; baselines late (A5-11) |
| 6.2.3 Several animations | ✓ `animation-tabs.spec.ts` | ✓ D-100 | ✓ ARIA tabs | `fetch-decode-execute.md` | 1; green at the next push |
| 6.2.4 Captions | ✓ `animation-live-region.spec.ts` | ✓ D-101 | ✓ | existing | 1; green at the next push |
| 6.2.5 Reduced motion | ✓ `animation-reduced-motion.spec.ts` | ✓ D-102 | ✓ | existing | 1; green at the next push |
| 6.2.6 Off-screen pause | ✓ `animation-offscreen.spec.ts` | ✓ D-103 | n/a | existing | 1; green at the next push |
| 6.2.7 Speed | ✓ `animation-speed.spec.ts` (loose, A5-02) | ✓ D-104 | ✓ labelled `select`, axe | existing | 1; green |
| 6.3.1 Step list and print | ✓ `animation-static.spec.ts`, snapshots | ✓ D-105; A1-21 closed | ✓ | existing | 1; pushed with 6.3.2, red (A5-12) |
| 6.3.2 Timing tests | ✓ `animation-timing.spec.ts` (flaky under load, A5-02) | ✓ traceability FR-65 | n/a | `routing.md` (`duration=`, `hold=`) | 1; red at HEAD (A5-12) |

## Checked and found sound

- **Build/runtime split (FR-71, ADR 004).** Routing and state run once at build time on the same layout the renderer draws. The runtime only replays corner points with precomputed offsets, and the bundle guard makes it impossible to import anything outside `runtime/`.
- **State machine semantics.** Reads at the start of the step, writes at arrival, copy semantics, first-listed wins with DL0606, `set`/`clear` win with DL0607, last of `set`/`clear` wins, signals never write. D1's `same`, `proto`, `signalEmpty` and `expr` cases all behave as `grammar-animation.md` and D-094 say.
- **Routing.** Bounded search (`MAX_ROUTES`, `MAX_STEPS`, Dijkstra bounds), tie margin as D-095, one-way links named in DL0603, `via` legs routed one by one, a bad `via` ignored with DL0604.
- **Player robustness.** A generation counter and the `running !== animations` check stop a cancelled loop from touching the next one. Pause, resume, step, back, reset, speed, tab switches, reduced-motion changes and printing mid-step all left a consistent state in my probes.
- **Accessibility of the controls.** Visible text is in every accessible name. Disabled buttons stay focusable (`aria-disabled`). The tabs are one tab stop with arrow keys, Home and End. The live region is polite and atomic, speaks once per step, and is silent in a hidden panel. Values follow the badges in the diagram's description.
- **Escaping, CSP and determinism** across every animation position, under hostile input (D1, P1).
- **Budgets.** Runtime JS 11.9 of 30 KB, with zero runtime dependencies.

## Remediation (after the gate, D-106)

The gate was approved on 2026-12-04, and the open questions were left to Claude (D-107). Status of each finding:

| ID | Status | Where |
|----|--------|-------|
| A5-01 | Fixed | DL0513 at build time (the animation keeps its step list, unbound); one shared IntersectionObserver and `beforeprint` listener; entries whose element left the page are dropped. `packages/core/test/animation/remediation.test.ts`, `e2e/animation-remediation.spec.ts` (`bb3abc3`). |
| A5-02 | Fixed | Phases chain on the exact clock; a 0 ms hold is skipped; the speed test holds to ±5 %; a 100 ms, no-hold case checks phase starts (Chromium, WebKit) (`907598b`). |
| A5-03 | Fixed | Generated captions numbered by position; rule in `grammar-animation.md` (`bb3abc3`). |
| A5-04 | Partly done; rest deferred | `docs/design/review/M5/` produced. The screen-reader and Safari/iOS passes move to the M7 gate (D-107, R-08). |
| A5-05 | Fixed | Traceability sizes and status, ADR 004's Decision, the grammar's status; the `play()` comment now holds (A5-08) (`381972c`). |
| A5-06 | Fixed | Print shows the first animation's start state (`bb3abc3`). |
| A5-07 | Fixed | The "Start:" line comes from the timeline (`bb3abc3`). |
| A5-08 | Fixed | `play()` settles on end, pause or reset (`bb3abc3`). |
| A5-09 | Accepted | Recorded on ADR 004 (D-106). |
| A5-10 | Open | Checked in desktop Firefox during the M7 manual pass (D-107). |
| A5-11 | Process | The D-107 visual changes ran the baselines workflow before pushing and commit their baselines under the same package. |
| A5-12 | Fixed before the gate | `fd87c46`, `55af60b`. |

