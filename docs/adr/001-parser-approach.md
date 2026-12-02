# ADR 001: Parser approach

- Status: **accepted** at Gate 3, 2026-12-02 (D-051)
- Resolves: OQ-5
- Related: R-10, FR-15, FR-18, NFR-08

## Context

Dialect has to do two kinds of parsing:

1. **Find its blocks in a Markdown document:**
   - ` ```tree `, ` ```diagram ` and ` ```animation ` fences;
   - `:::page` containers, including nested ones.

   It must ignore anything inside code blocks. All adapters (markdown-it, remark, and later Obsidian) must agree exactly on what is a Dialect block (R-10).
2. **Parse the three mini-languages.** The grammars (`docs/spec/`) are line-based, and every error must recover at line level with an exact location and a helpful message (FR-15, FR-18).

## Options

| Option | For | Against |
|--------|-----|---------|
| **A. Hand-written, line-based parsers in the core, plus a small CommonMark-aware block scanner** | No dependency. Exact spans. Recovery and messages designed per rule. Small and fast. | We must test the scanner against CommonMark's fence and indented-code rules ourselves. |
| B. Parser generator (Peggy, Chevrotain, nearley) | A grammar file close to the EBNF | A build dependency. PEG error recovery and messages are weak by default, and line-level recovery needs workarounds. Generated code is harder to audit. |
| C. Let each host find the blocks (markdown-it tokens, remark nodes) | Reuses the hosts' parsers | Each host finds blocks slightly differently, which is exactly R-10. The core could no longer see the whole document. |

## Decision

**Option A.**

- **The block scanner.** `packages/core` contains a block scanner that understands just enough CommonMark to:
  - find fenced code blocks (backtick and tilde fences, length rules, indentation up to 3 spaces);
  - find indented code blocks;
  - find `:::` directive lines, outside code.

  It returns Dialect blocks and Markdown chunks with exact source spans. It is checked **differentially against markdown-it** (a CommonMark-compliant parser) on generated documents. The CommonMark spec examples are not copied into the repository: the spec text is CC-BY-SA, which does not mix well with Dialect's MIT licence. (Amended in WBS 2.2.1.)
- **The mini-languages.** Each has a hand-written parser that reads one line at a time, with a small tokenizer for names, quoted strings and arrows. An unparseable line produces one diagnostic and is skipped; it never aborts the block.
- **Hosts.** Hosts never decide what is a Dialect block. They receive placeholders from the core (ADR 005).

## Consequences

- No parsing dependency in the core.
- The grammar docs are the specification. Parser tests are written from their valid and invalid examples.
- The fuzz test (NFR-08) covers the scanner as well as the parsers.
- A rejected alternative to note: if the grammars ever grow beyond line-based statements, revisit option B.
