# ADR 006: Dependencies

- Status: **accepted** at Gate 3, 2026-12-02 (D-051)
- Related: D-039 (zero runtime dependencies), NFR-03, NFR-06, NFR-13

## Decision

**The browser runtime has no dependencies** (D-039).

Every other dependency is justified below. Each must have a permissive licence compatible with MIT and pass `npm audit` with no high or critical issues. Adding a dependency needs a new ADR or an amendment to this one.

### Shipped to users (`dependencies`)

| Package | Used by | Why | Licence | Alternative considered |
|---------|---------|-----|---------|------------------------|
| `markdown-it` | `@dialect-md/markdown-it` (peer dependency), `@dialect-md/cli` | The MVP host (D-002, ADR 005) | MIT | Writing our own CommonMark renderer: far too much work, and worse quality |
| `markdown-it-front-matter`: **not used** | — | Front matter is a flat key list (grammar §2); the core's 30-line reader handles it | — | A YAML library: unnecessary for flat keys |
| `sanitize-html` | `@dialect-md/cli`, only for `--allow-html` (FR-07) | A maintained allowlist sanitiser that runs in Node with no DOM | MIT | DOMPurify + jsdom: a much heavier install for the same job |
| `unified`, `remark-parse`, `remark-gfm`, `remark-rehype`, `rehype-stringify` | `@dialect-md/remark` (peer dependencies) | The remark host (FR-82, Should) | MIT | — |

The core package (`@dialect-md/core`) has **no dependencies**.

### Built into Node, so no dependency is needed

- Argument parsing: `node:util` `parseArgs`.
- File watching: `fs.watch` with `recursive`.
- Preview server and live reload: `node:http` and server-sent events.
- Hashing for the CSP: `node:crypto`.

### Development only (`devDependencies`, never shipped)

| Package | Why |
|---------|-----|
| `typescript`, `eslint`, `typescript-eslint`, `prettier` | NFR-10 |
| `vitest` | Unit and snapshot tests |
| `fast-check` | Property-based fuzzing (NFR-08) |
| `markdown-it` (as a dev dependency of the workspace) | The CommonMark reference in the core's differential tests (ADR 001). The core's source code may not import it: the ESLint boundary rule allows it in `packages/core/test/**` only. |
| `playwright`, `@axe-core/playwright` | Browser, accessibility and visual tests (NFR-05, NFR-07) |
| `esbuild` | Bundling and minifying the runtime (NFR-02) |
| `subset-font` | Font subsetting and the advance-width table (ADR 003), run once by a dev script; the output is committed |
| `license-checker-rseidelsohn` (or equivalent) | Licence allowlist in CI (NFR-13) |

Licences checked on the npm registry on 2026-12-02. Everything above is MIT, except:

- `subset-font` and `license-checker-rseidelsohn`: BSD-3-Clause;
- `@axe-core/playwright`: MPL-2.0.

These are development tools that are never distributed with Dialect, so they put no conditions on Dialect's MIT licence. The CI licence allowlist (NFR-13) applies strictly to **shipped** dependencies (MIT, ISC, BSD-2/3-Clause, Apache-2.0, 0BSD, BlueOak-1.0.0, PSF-2.0) and also allows MPL-2.0 for dev-only packages.

**Amendment (WBS 2.2.1, D-054):** `markdown-it` depends on `argparse` (PSF-2.0, the Python Software Foundation licence) for its command line. PSF-2.0 is an OSI-approved permissive licence that, like MIT, only requires keeping its copyright notice, so it is compatible with Dialect's MIT licence. It is added to the shipped allowlist, and argparse will be listed in `THIRD_PARTY_NOTICES` (WBS 8.3.2).

**Amendment (WBS 3.1.2, D-063):** `esbuild` is installed with its install script denied (`allowBuilds` in `pnpm-workspace.yaml`); it runs from its platform binary package without it. Every dependency's install script stays denied unless reviewed and recorded here.

**Amendment (WBS 7.1.2, D-109):** `unified`, `remark-parse`, `remark-gfm`, `remark-rehype` and `rehype-stringify` are peer dependencies of `@dialect-md/remark`, as listed above, and also workspace dev dependencies so the adapter's tests can run. All are MIT; `pnpm audit` reports no vulnerabilities, and none has an install script.

**Amendment (WBS 7.2.3, D-112):** `sanitize-html` is now a dependency of `@dialect-md/cli`, as planned above (with `@types/sanitize-html` as a dev dependency). It brings `htmlparser2`, `postcss` and small helpers; all are MIT, BSD-2-Clause or BSD-3-Clause, none has an install script, and `pnpm audit` reports no vulnerabilities. The CLI bundle keeps it external. The licence check now covers every workspace package's dependencies (`pnpm -r licenses list`): before, only the root's were read, so nothing counted as shipped.

## Consequences

- An install for authors (CLI) is small: markdown-it, sanitize-html and our own packages.
- Every dependency added in Phase 3 needs an amendment here before its work package can be done (Definition of Done, item 4).
