# Dialect: project memory

A Markdown extension library that compiles notes written in an easy code form into interactive web elements. These include collapsible trees, pop-out page cards, tables, structured diagrams with buses, and click-to-play state-based animations.

## Source of truth
- **`docs/project-brief.md`** is the full brief: locked decisions, phases, auditing, design and sample requirements. Read it before starting or resuming any phase.
- `docs/requirements.md`, `docs/wbs.md`, `docs/risks.md` and `docs/adr/` are created in Phases 0–2. Once they are approved, they take precedence over the brief on detail. The brief still governs the locked decisions.
- `demo/fixtures/aqa-7517.md` is the reference sample. It must always render correctly.

## Current status
<!-- Claude: update this block at every gate. Keep it to a few lines. -->
- Phase: **1 (Plan)**, at **Gate 2**. `docs/wbs.md` (WBS, dictionary, milestones, critical path, DoD), `docs/risks.md`, `docs/traceability.md` drafted 2026-12-02
- Last gate passed: Gate 1, requirements approved 2026-12-02 (D-046)
- User action before M7: try to create the npm org `dialect`; fallback `@dialect-md` (D-047)
- Next action: wait for Gate 2 approval, then Phase 2 (WBS 1.2.1–1.2.7: grammars, AST types, ADRs with spikes, design system, mock-ups) and stop at Gate 3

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
- _TBD in Phase 2_

## Keep this file short
Put detail in `docs/`. Only update the status block and commands here, plus any rule the user asks to make permanent.
