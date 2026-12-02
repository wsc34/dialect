import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Diagnostic } from '../src/ast.js';
import { countBySeverity, formatDiagnostic, formatDiagnostics } from '../src/format.js';
import { link } from '../src/link.js';
import { parse } from '../src/parse/document.js';

const fixtures = new URL('../../../demo/fixtures/', import.meta.url);
const at = (line: number, column: number) => ({
  start: { line, column, offset: 0 },
  end: { line, column: column + 1, offset: 1 },
});

describe('formatter (FR-16)', () => {
  it('prints file:line:col severity code message, with the suggestion on the next line', () => {
    const d: Diagnostic = {
      code: 'DL0402',
      severity: 'error',
      message: 'unknown element `MAR2` in wire',
      suggestion: 'did you mean `MAR`?',
      span: at(42, 7),
    };
    expect(formatDiagnostic(d, 'notes.md')).toBe(
      'notes.md:42:7 error DL0402 unknown element "MAR2" in wire\n  suggestion: did you mean "MAR"?',
    );
  });

  it('shows code marks of any length as quotes', () => {
    const d: Diagnostic = {
      code: 'DL0502',
      severity: 'error',
      message: 'x',
      suggestion: 'e.g. ```diagram id=cpu```',
      span: at(1, 1),
    };
    expect(formatDiagnostic(d)).toBe('<input>:1:1 error DL0502 x\n  suggestion: e.g. "diagram id=cpu"');
  });

  it('makes control and bidi characters in author text visible, so they cannot reach the terminal', () => {
    const d: Diagnostic = {
      code: 'DL0402',
      severity: 'error',
      message: 'unknown element `\u001b[2J\u{202e}evil` in wire',
      span: at(1, 1),
    };
    expect(formatDiagnostic(d, 'a\nb.md')).toBe(
      String.raw`a\u{a}b.md:1:1 error DL0402 unknown element "\u{1b}[2J\u{202e}evil" in wire`,
    );
  });

  it('counts by severity', () => {
    const ds = parse('```tree\n- R\n```\n:::page\n').diagnostics;
    expect(countBySeverity(ds)).toEqual({ error: 2, warning: 1, info: 0 });
  });
});

describe('diagnostics of every fixture (FR-15 snapshots)', () => {
  const names = readdirSync(fixtures)
    .filter((n) => n.endsWith('.md'))
    .sort();

  it('has fixtures', () => {
    expect(names.length).toBeGreaterThanOrEqual(5);
  });

  it.each(names)('%s', async (name) => {
    const doc = parse(readFileSync(new URL(name, fixtures), 'utf8'), { file: name });
    const all = [...doc.diagnostics, ...link(doc).diagnostics];
    await expect(formatDiagnostics(all, name) + '\n').toMatchFileSnapshot(
      `__snapshots__/diagnostics/${name.replace(/\.md$/, '.txt')}`,
    );
  });
});
