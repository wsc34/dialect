# Working on Dialect

## Setup

Node 24 or later, and pnpm through corepack:

```bash
corepack enable
pnpm i
pnpm exec playwright install   # once, for the browser tests
```

## Commands

| Command | What it does |
|---------|--------------|
| `pnpm check` | Everything CI checks without a browser: types, lint, lint-rule proofs, the colour rule, dead exports, formatting, the API reference and docs links, unit tests, size budgets and licences. Run it before every commit. |
| `pnpm build` | The core, the stylesheet, the browser runtime, the CLI, and the public gallery in `dist/gallery/`. |
| `pnpm e2e` | The browser tests in Chromium, Firefox and WebKit (after `pnpm build`). |
| `pnpm perf` | The performance budgets on the stress document (after `pnpm build`); see [performance](performance.md). |
| `pnpm gallery` | Builds, then regenerates the developer harness `demo/index.html` that the browser tests use. |
| `pnpm docs:api` | Regenerates [the API reference](api.md) from the exported types and their doc comments. `pnpm check` fails if it is out of date. |
| `pnpm contrast` | Checks the colour tokens against WCAG contrast. |
| `pnpm notices` | Regenerates `THIRD_PARTY_NOTICES.md` and the packages' `LICENSE` copies. `pnpm check:licences` fails if they are out of date. |
| `pnpm pack:smoke` | Packs the four packages as they would be published, installs them into an empty project and uses them (after `pnpm build`; needs the npm registry). |

Visual baselines are made on CI, so they match its fonts: run the `Visual baselines` workflow, review the images, and commit `e2e/__screenshots__/`.

## Layout

```
packages/core/          parser, link pass, layout, timelines, renderer, and the browser runtime
packages/markdown-it/   the markdown-it plugin
packages/remark/        the remark adapter
packages/cli/           the `dialect` command
demo/fixtures/          sample documents; aqa-7517.md is the reference sample
e2e/                    browser tests
docs/                   the guide, references, specification, decisions and audits
```

The project's process, decisions and audits are in `docs/`: the [brief](project-brief.md), [requirements](requirements.md), [work breakdown](wbs.md), [decision log](decision-log.md), [architecture decisions](adr/) and [audits](audits/). Every package of work is done when it meets the Definition of Done in the work breakdown.

## Rules that keep it safe and small

- Author content is untrusted: everything is escaped or sanitised, there is no `eval` or `new Function`, and the output works under a strict Content Security Policy (no inline styles or event handlers).
- The core never imports an adapter, and the browser runtime has no dependencies. A new runtime dependency needs an architecture decision.
- Colours live only in `packages/core/styles/tokens.css`.
- Respect reduced motion, keep everything keyboard operable, and announce animation steps.

## Working with Claude Code

This project is built with [Claude Code](https://claude.com/claude-code). `CLAUDE.md` holds its standing instructions and a status block it updates at each gate, so a fresh session knows where the project stands. From this folder:

- `claude --continue` reopens the most recent session.
- `claude --resume dialect` reopens the session by name.
- `claude --resume` shows a picker; Ctrl+A in it shows sessions from every folder.

## Releasing

See [releasing](release.md): publishing needs the maintainer's approval each time.
