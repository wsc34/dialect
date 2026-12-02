import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALL_CODES, severityOf } from '../src/diagnostics.js';
import { levenshtein, nearest } from '../src/suggest.js';

describe('diagnostic codes', () => {
  it('match the catalogue in docs/spec/diagnostics.md, code for code and severity for severity', () => {
    const catalogue = readFileSync(new URL('../../../docs/spec/diagnostics.md', import.meta.url), 'utf8');
    const rows = [...catalogue.matchAll(/^\| (DL\d{4}) \| (error|warning|info) \|/gm)].map((m) => [
      m[1],
      m[2],
    ]);
    expect(rows.length).toBeGreaterThan(50);
    expect(ALL_CODES.map((c) => [c, severityOf(c)])).toEqual(rows);
  });
});

describe('suggestions', () => {
  it('measures edit distance by code point', () => {
    expect(levenshtein('kitten', 'sitting')).toBe(3);
    expect(levenshtein('', 'abc')).toBe(3);
    expect(levenshtein('café', 'cafe')).toBe(1);
  });

  it('suggests the nearest candidate within 40 % of the length, case-insensitively', () => {
    expect(nearest('MAR2', ['PC', 'MAR', 'MDR'])).toBe('MAR');
    expect(nearest('buss', ['box', 'wire', 'bus'])).toBe('bus');
    expect(nearest('Fundementals', ['Fundamentals', 'Data'])).toBe('Fundamentals');
    expect(nearest('xyz', ['PC', 'MAR'])).toBeUndefined();
    expect(nearest('mar', ['MAR'])).toBeUndefined(); // identical keys are not suggestions
  });
});
