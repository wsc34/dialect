/**
 * No source file may contain invisible bidirectional or control characters ("trojan source",
 * CVE-2021-42574). Write them as escapes in code instead. Checked by code point, so this file
 * itself contains only ASCII.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const SKIP = new Set(['node_modules', '.git', 'dist', 'coverage', 'fonts', '.out', 'test-results']); // .out, test-results: generated test output (the XSS corpus writes control characters on purpose)
const EXTENSIONS = /\.(ts|js|mjs|cjs|json|md|txt|css|html|yml|yaml)$/;

/** Tab, LF and CR are allowed; every other C0, DEL, C1 and bidi control is not. */
function unsafe(code: number): boolean {
  if (code === 0x09 || code === 0x0a || code === 0x0d) return false;
  return (
    code <= 0x1f ||
    (code >= 0x7f && code <= 0x9f) ||
    code === 0x200e ||
    code === 0x200f ||
    (code >= 0x202a && code <= 0x202e) ||
    (code >= 0x2066 && code <= 0x2069)
  );
}

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (SKIP.has(name)) return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : EXTENSIONS.test(name) ? [path] : [];
  });
}

describe('source hygiene', () => {
  it('has no invisible bidi or control characters in any text file', () => {
    const offenders: string[] = [];
    for (const file of files(root)) {
      const text = readFileSync(file, 'utf8');
      for (const ch of text) {
        if (unsafe(ch.codePointAt(0) as number)) {
          offenders.push(`${file.slice(root.length)}: U+${(ch.codePointAt(0) as number).toString(16)}`);
          break;
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('detects what it should', () => {
    expect(unsafe(0x202e)).toBe(true);
    expect(unsafe(0x1b)).toBe(true);
    expect(unsafe(0x0a)).toBe(false);
    expect(unsafe(0x41)).toBe(false);
  });
});

/**
 * Page ids may start with a digit (`4-7-fundamentals…`), which a `#id` selector cannot express
 * (M1 audit A1-18). The runtime must look ids up with `getElementById`, or `[id="…"]` and
 * `CSS.escape`, never by building a `#` selector.
 */
const ID_SELECTOR = /querySelector(?:All)?(?:<[^>]*>)?\(\s*[`'"]#\$?\{?/;

describe('runtime id lookups (A1-18)', () => {
  it('never builds a #id selector', () => {
    const dir = fileURLToPath(new URL('../src/runtime/', import.meta.url));
    const offenders = readdirSync(dir)
      .filter((name) => name.endsWith('.ts'))
      .filter((name) => ID_SELECTOR.test(readFileSync(join(dir, name), 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('detects what it should', () => {
    expect(ID_SELECTOR.test('doc.querySelector(`#${id}`)')).toBe(true);
    expect(ID_SELECTOR.test("el.querySelectorAll<HTMLElement>('#main')")).toBe(true);
    expect(ID_SELECTOR.test('doc.querySelector(`[id="${CSS.escape(id)}"]`)')).toBe(false);
  });
});
