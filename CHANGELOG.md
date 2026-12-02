# Changelog

All notable changes to Dialect. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- Document scanner (WBS 2.2.1): finds `tree`, `diagram` and `animation` fences, `:::page` containers and front matter with exact positions; checked against markdown-it on generated documents. New diagnostic DL0109 (unclosed code fence).
- CI on GitHub Actions (WBS 2.1.2): checks on Node 24 and 26, size budgets, `pnpm audit` and a licence allowlist.
- Monorepo scaffold (WBS 2.1.1): pnpm workspaces, strict TypeScript, ESLint with project rules, Prettier and Vitest. Node 24+ (D-053).
- `@dialect-md/core` AST, link and timeline types (WBS 1.2.4).
- Specification: grammars, diagnostics catalogue, ADRs 001–006, design system and mock-ups (Phase 2).
