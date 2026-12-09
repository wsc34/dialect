# Dialect: project memory

A Markdown extension library that compiles notes written in an easy code form into interactive web elements. These include collapsible trees, pop-out page cards, tables, structured diagrams with buses, and click-to-play state-based animations.

## Source of truth
- **`docs/project-brief.md`** is the full brief: locked decisions, phases, auditing, design and sample requirements. Read it before starting or resuming any phase.
- `docs/requirements.md`, `docs/wbs.md`, `docs/risks.md` and `docs/adr/` are created in Phases 0–2. Once they are approved, they take precedence over the brief on detail. The brief still governs the locked decisions.
- `demo/fixtures/aqa-7517.md` is the reference sample. It must always render correctly.

## Current status
<!-- Claude: update this block at every gate. Keep it to a few lines. -->
- Phase: **3 (Build)**, milestone **M7** (hardening and release)
- Last gate passed: M7 gate, approved 2026-12-09 (D-127; audit `docs/audits/M7-audit.md`, remediation A7-01 to A7-05, D-128). Commit rule: D-075 as narrowed by D-083
- npm scope: `@dialect-md/*` (D-052); CLI command `dialect`
- Done: WBS 2.1.1 (scaffold), 2.1.2 (CI on GitHub Actions, `wsc34/dialect`), 2.2.1 (scanner), 2.2.6 (attributes, front matter), 2.2.2 (tree parser), 2.2.3 (document/page parser), 2.2.4 (diagram parser), 2.2.5 (animation parser), 2.3.1 (page ↔ node links), 2.3.2 (duplicate/orphan pages), 2.3.3 (animation binding), 2.4.1 (diagnostic formatter), 2.5.1 (render skeleton; R-18 closed), 2.4.2 (fallback and fuzzing), 2.5.2 (dev gallery). M1 remediation (audit A1-01 to A1-08, A1-14), 3.1.1 (base token stylesheet), 3.1.2 (runtime skeleton), 3.1.3 (browser harness), 3.2.1 (tree rendering), 3.2.2 + 3.2.3 (tree collapse and keyboard, one commit, D-066), 3.2.4 (tree responsive), 3.3.1 (card dialog), 3.3.2 (card stack), 3.3.3 (deep links), 3.3.4 (bottom sheet), 3.3.5 (card sizing and transition), 3.3.6 (inline fallback sections), M2 remediation (A2-01 to A2-08, D-076), 4.1.1 (fonts), 4.1.2 (theming), 4.2.1 (tables), 4.3.1 (print), 4.3.2 (no-JS check), 4.4.1 (design review, `docs/design/review/M3/`), M3 remediation (A3-01 to A3-10, D-084), 5.1.1 (diagram graph model), 5.2.1 (bus placement), 5.2.2 (bus routing), 5.2.3 (label fitting), 5.3.1 (diagram SVG), 5.3.2 (diagram text alternative), 5.3.3 (lazy diagrams), 5.4.1 (flow template), 5.4.3 (tree chart view, D-092), 5.4.2 (reserved-syntax diagnostics), M4 remediation (A4-01 to A4-06, D-093), 6.1.1 (state model, D-094), 6.1.2 (routing, D-095), 6.1.3 (timeline precompute, D-096), DR4-01 (D-097), 6.2.1 (player, D-098), 6.2.2 (playback controls, D-099; A2-11 closed), 6.2.3 (multiple animations, D-100), 6.2.4 (live-region captions, D-101), 6.2.5 (reduced motion, D-102), 6.2.6 (off-screen pause, D-103), 6.2.7 (speed control, D-104), 6.3.1 (static step list and print, D-105), 6.3.2 (timing tests), M5 remediation (A5-01 to A5-08, D-106, D-107), 7.1.1 (markdown-it adapter, D-108), 7.1.2 (remark adapter, D-109), 7.2.1 (CLI single file, D-110), 7.2.2 (CLI site mode, D-111), 7.2.3 (CLI options, D-112), 7.2.4 (watch mode, D-113), 7.3.1 (gallery samples 1–5, D-114), DR5-01 (passing tokens, D-115), 7.3.2 (edge-case samples, D-116), 7.3.3 (Pages workflow, D-117), M6 remediation (A6-01 to A6-10, D-118), gallery page styles (D-119), diagram styles (FR-94, D-120), 8.1.1 (performance suite, D-121), 8.1.2 (layout shift on start, D-122), 8.2.1 (security pass, A6-11, D-123), 8.2.2 automated half (D-124; manual script `docs/audits/M7-manual-checks.md`), 8.3.1 (docs, D-125), 8.3.2 (licences and packaging, D-126), 8.4.1 (release audit), M7 remediation (A7-01 to A7-05, D-128), 8.4.2 preparation (packages at 1.0.0, `publishConfig.access` public, CHANGELOG `[1.0.0]` section, still `private`; CI green at `118a06d`).
- Next action: waiting on the user. (1) They run `docs/audits/M7-manual-checks.md` (NVDA, VoiceOver, iPhone) on the live gallery https://wsc34.github.io/dialect/ and report results: fix anything found, then record the results in `docs/audits/M7-audit.md`. (2) On their explicit approval to publish, follow `docs/release.md` (remove `private`, set the CHANGELOG date, rebuild, `pack:smoke`, user runs `npm login`, publish core → markdown-it → remark → cli, tag `v1.0.0`, GitHub release). Never publish without that approval. Open audit notes A7-07 to A7-12 do not block release; gallery style stays Notebook unless the user chooses otherwise.

## Process rules
- Work in phases with **gates**. Stop at each gate and wait for the user's approval. Do not write production code before Gate 2 (plan) is approved.
- Ask about anything that would be expensive to change later. Record every decision in `docs/decision-log.md`.
- Never reopen a locked decision (brief §1) silently. If one proves unworkable, stop and explain with evidence.
- Commit once per work package, with the WBS ID in the message, e.g. `WBS 2.3.1: tree node link resolution`.
- A package is done only when it meets the Definition of Done: tests pass, types are clean, docs are updated, accessibility is checked and a demo sample is added.
- At each milestone gate:
  - give a short status report;
  - update the demo gallery;
  - write `docs/audits/M<n>-audit.md`, with the audit run as an independent pass (a subagent with no build context) where possible.

## Engineering conventions
- TypeScript (strict). Keep the runtime small, and justify every runtime dependency in an ADR.
- The core (`packages/core`) never imports an adapter.
- Source files must stay readable as plain Markdown without the library.
- Author content is untrusted:
  - sanitise everything;
  - no `eval` or `new Function`;
  - output must work under a strict CSP.
- Respect `prefers-reduced-motion`. Keep everything keyboard operable, and announce animation steps in a live region.
- Build cards, diagrams and animations lazily. Pause animations that are off-screen.

## Commands
<!-- Claude: fill in once the tooling is chosen (install, dev server, test, lint, build demo). -->
- Setup: Node 24+, then `pnpm i` (pnpm via corepack)
- `pnpm check`: typecheck, lint, lint-rule proofs, format check, tests, size budgets, licences (run before every commit)
- `pnpm e2e`: Playwright browser tests (run `pnpm build` first; `pnpm exec playwright install` once). Visual baselines: run the `Visual baselines` workflow, review, commit `e2e/__screenshots__/`
- `pnpm perf`: the NFR-04 measurements on the stress document, alone, in Chromium (run `pnpm build` first); figures in `e2e/.out/perf/nfr-04.json`, see `docs/performance.md`
- `pnpm notices`, `pnpm pack:smoke`: regenerate the notices and LICENSE copies; pack, install and use the four packages (after `pnpm build`)
- `pnpm docs:api`: regenerate `docs/api.md` from the exported types (`pnpm check` fails if it is stale)
- `pnpm test`: Vitest (unit + `*.test-d.ts` type tests via `tsconfig.typetests.json`)
- `pnpm build`: compile `@dialect-md/core` to `packages/core/dist`, the stylesheet to `dist/runtime/dialect.css`, the browser runtime to `dist/runtime/dialect.js`, and the CLI to `packages/cli/dist/` (run it with `node packages/cli/bin/dialect.js build file.md`)
- `pnpm gallery`: build, then regenerate the developer harness `demo/index.html` from `demo/fixtures/*.md` (the browser tests use it). The public gallery is built by `pnpm build` into `dist/gallery/` with the CLI (D-114); `pnpm gallery:styles` builds the three style previews (D-119)
- `pnpm lint:colours`: no colour values outside `packages/core/styles/tokens.css` (FR-90)
- `pnpm contrast`: WCAG check of the design tokens
- `pnpm check:size`, `pnpm check:licences`: size budgets and licence allowlist (also run in CI)

## Keep this file short
Put detail in `docs/`. Only update the status block and commands here, plus any rule the user asks to make permanent.
