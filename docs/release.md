# Releasing

The steps for v1.0.0 (WBS 8.4.2) and later releases. They come from the M7 audit's checklist (A7-06). Publishing is an outward action: it needs the user's approval each time, and the packages stay `"private": true` until then, so nothing can be published by accident.

## Already done for 1.0.0

- The four packages are at version `1.0.0`; the adapters' `workspace:*` dependency on the core becomes `1.0.0` when packed.
- `publishConfig.access` is `public` (scoped packages are otherwise published as restricted, which `npm publish --dry-run` does not catch).
- `CHANGELOG.md` has a `[1.0.0]` section and compare links.
- `@types/markdown-it` is an optional peer dependency of `@dialect-md/markdown-it` (A7-07b).

## Before publishing

1. The user completes `docs/audits/M7-manual-checks.md` (NVDA, VoiceOver, iPhone) and the results are recorded in the M7 audit. Fix anything they find first.
2. `main` is green on CI, and the gallery is live.

## Publishing (only with the user's approval)

1. Remove `"private": true` from the four `packages/*/package.json`.
2. Replace "release date set when it is published" in `CHANGELOG.md` with the date (`YYYY-MM-DD`).
3. `pnpm check`, `pnpm build` (the CLI's `--version` is fixed at build time, so build after any version change), `pnpm pack:smoke`.
4. Commit `WBS 8.4.2: release v1.0.0`, push, and wait for CI.
5. `npm login` as the owner of the `@dialect-md` scope (the user runs this themselves).
6. For each package, in this order, `core`, `markdown-it`, `remark`, `cli`: `pnpm publish --dry-run` in `packages/<name>`, read the file list, then `pnpm publish` (pnpm applies `publishConfig` and turns `workspace:*` into the version).
7. `git tag v1.0.0`, push the tag, and create the GitHub release from the CHANGELOG section.
8. Check: `npm view @dialect-md/core version`; in an empty folder, `npx @dialect-md/cli --version`.

## Later releases

Bump all four packages to the same version, add a CHANGELOG section, then follow the publishing steps.
