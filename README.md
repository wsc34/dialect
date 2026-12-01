# Dialect

A Markdown extension that turns notes written in an easy code form into interactive web elements.

## Getting started with Claude Code

```bash
cd dialect
git init && git add . && git commit -m "Project scaffold"
claude -n dialect
```

First message to Claude:

> Read CLAUDE.md and docs/project-brief.md, then start Phase 0.

Claude Code loads `CLAUDE.md` automatically in every session in this folder. It holds the standing rules and a status block that Claude updates at each gate, so a fresh session knows where the project stands.

## Resuming later

Run these from inside this folder:

- `claude --continue` reopens the most recent session in this folder.
- `claude --resume dialect` reopens the session by name.
- `claude --resume` shows a picker; press Ctrl+A in it to see sessions from every folder.

## Layout

```
CLAUDE.md                  standing instructions and project status
docs/project-brief.md      full brief (locked decisions, phases, audits, design, samples)
docs/adr/                  architecture decision records (Phase 2)
docs/audits/               milestone audit reports
demo/fixtures/aqa-7517.md  reference sample
```
