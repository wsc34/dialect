/**
 * WBS 3.1.1: the runtime stylesheet is consistent with the design tokens (FR-90, FR-91).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const styles = new URL('../styles/', import.meta.url);
const tokens = readFileSync(new URL('tokens.css', styles), 'utf8');
const base = readFileSync(new URL('base.css', styles), 'utf8');

/** Custom properties declared inside the first block that follows `selector`. */
function declared(css: string, selector: string): Set<string> {
  const start = css.indexOf(selector);
  expect(start, selector).toBeGreaterThanOrEqual(0);
  const open = css.indexOf('{', start);
  let depth = 0;
  let end = open;
  for (; end < css.length; end++) {
    if (css[end] === '{') depth++;
    if (css[end] === '}' && --depth === 0) break;
  }
  const body = css.slice(open, end);
  return new Set([...body.matchAll(/(--dl-[\w-]+)\s*:/g)].map((m) => m[1] as string));
}

const allDeclared = new Set([...tokens.matchAll(/(--dl-[\w-]+)\s*:/g)].map((m) => m[1] as string));

describe('runtime stylesheet (WBS 3.1.1)', () => {
  it('uses only tokens that exist', () => {
    const used = new Set([...(tokens + base).matchAll(/var\((--dl-[\w-]+)/g)].map((m) => m[1] as string));
    // Set by the runtime, with a fallback in the stylesheet: the sheet's swipe offset (D-071)
    // and the card's closing transform (D-072).
    const runtimeSet = new Set(['--dl-drag', '--dl-from']);
    expect([...used].filter((t) => !allDeclared.has(t) && !runtimeSet.has(t))).toEqual([]);
  });

  it('draws blueprint (D-120) on screen only, outside forced colours, with every colour token set', () => {
    expect(tokens).toMatch(
      /@media screen and \(forced-colors: none\)\s*\{\s*\.dl-style-blueprint :where\(\.dl-diagram-svg, \.dl-chart-view\)/,
    );
    expect(base).toMatch(
      /@media screen and \(forced-colors: none\)\s*\{\s*\.dl-style-blueprint \.dl-diagram-svg/,
    );
    const set = declared(tokens, '.dl-style-blueprint :where(');
    const colours = [...declared(tokens, '.dl-theme-dark {')].filter(
      (t) => !/shadow|scrim|shade|focus-ring/.test(t),
    );
    expect(colours.filter((t) => !set.has(t))).toEqual([]);
  });

  it('declares no tokens outside tokens.css', () => {
    expect([...base.matchAll(/(--dl-[\w-]+)\s*:/g)].map((m) => m[1])).toEqual([]);
  });

  it('gives the system dark mode exactly the forced dark theme (FR-91)', () => {
    const forced = declared(tokens, '.dl-theme-dark {');
    const system = declared(tokens, ':root:not(.dl-theme-light) {');
    const light = declared(tokens, '.dl-theme-light {');
    expect([...system].sort()).toEqual([...forced].sort());
    expect([...forced].sort()).toEqual([...light].sort());
    const block = (sel: string) =>
      tokens.slice(tokens.indexOf(sel), tokens.indexOf('}', tokens.indexOf(sel)));
    const values = (sel: string) =>
      block(sel)
        .replace(/^[^{]*\{/, '')
        .replace(/\s+/g, ' ')
        .trim();
    expect(values(':root:not(.dl-theme-light) {')).toBe(values('.dl-theme-dark {'));
  });

  it('follows the system unless a theme is forced (D-034)', () => {
    expect(tokens).toMatch(
      /@media screen and \(prefers-color-scheme: dark\)\s*\{[^{]*:root:not\(\.dl-theme-light\)/,
    );
  });

  it('prints in the light theme: dark applies on screen only (FR-92, D-080)', () => {
    expect(tokens).toMatch(/@media screen\s*\{\s*\.dl-theme-dark\s*\{/);
    expect(tokens).not.toMatch(/@media \(prefers-color-scheme/);
    expect(tokens).toMatch(/:root,\s*\.dl-theme-light\s*\{/);
  });

  it('stops motion under prefers-reduced-motion', () => {
    expect(tokens).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*--dl-dur-base: 0ms/);
  });
});

describe('theming docs (WBS 4.1.2, FR-90)', () => {
  it('document every token, and no token that does not exist', () => {
    const docs = readFileSync(new URL('../../../docs/theming.md', import.meta.url), 'utf8');
    const documented = new Set([...docs.matchAll(/`(--dl-[\w-]+)`/g)].map((m) => m[1] as string));
    const runtimeSet = new Set(['--dl-drag', '--dl-from']);
    expect([...allDeclared].filter((t) => !documented.has(t))).toEqual([]);
    expect([...documented].filter((t) => !allDeclared.has(t) && !runtimeSet.has(t))).toEqual([]);
  });
});
