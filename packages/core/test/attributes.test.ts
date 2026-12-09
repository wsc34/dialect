import { describe, expect, it } from 'vitest';
import type { SourceSpan } from '../src/ast.js';
import { durationValue, idValue, readAttributes, textValue } from '../src/attributes.js';
import { readFrontMatter } from '../src/front-matter.js';
import { scan } from '../src/scan.js';

const span = (column: number, length: number): SourceSpan => ({
  start: { line: 1, column, offset: column - 1 },
  end: { line: 1, column: column + length, offset: column - 1 + length },
});

const schema = {
  id: idValue,
  title: textValue,
  duration: durationValue(100, 10_000),
  open: {
    parse: (raw: string) =>
      raw === 'all' ? ('all' as const) : /^[1-9]\d*$/.test(raw) ? Number(raw) : undefined,
    rule: '`all` or a whole number ≥ 1',
  },
};
const read = (input: string) => readAttributes(input, span(11, input.length), 'diagram', schema);

describe('fence attributes (grammar §1)', () => {
  it('reads bare and quoted values, with escapes', () => {
    const r = read('id=cpu title="Von \\"Neumann\\" CPU" open=all duration=1.5s');
    expect(r.values).toEqual({ id: 'cpu', title: 'Von "Neumann" CPU', open: 'all', duration: 1500 });
    expect(r.diagnostics).toEqual([]);
  });

  it('records the span of each attribute', () => {
    const r = read('id=cpu  open=2');
    expect(r.spans.id?.start.column).toBe(11);
    expect(r.spans.open?.start.column).toBe(19);
  });

  it('warns about an unknown key and ignores it (DL0101)', () => {
    const r = read('id=cpu colour=red');
    expect(r.values).toEqual({ id: 'cpu' });
    expect(r.diagnostics.map((d) => [d.code, d.message])).toEqual([
      ['DL0101', 'unknown attribute `colour` for `diagram`; ignored'],
    ]);
  });

  it('rejects an invalid value and keeps the default (DL0102)', () => {
    const r = read('open=lots id=9x duration=20s');
    expect(r.values).toEqual({});
    expect(r.diagnostics.map((d) => d.code)).toEqual(['DL0102', 'DL0102', 'DL0102']);
    expect(r.diagnostics[0]?.message).toBe('invalid value `lots` for `open`: `all` or a whole number ≥ 1');
  });

  it('keeps the first of repeated keys (DL0103)', () => {
    const r = read('id=cpu id=gpu');
    expect(r.values).toEqual({ id: 'cpu' });
    expect(r.diagnostics.map((d) => d.code)).toEqual(['DL0103']);
  });

  it('reports malformed tokens without losing the rest (DL0102)', () => {
    const r = read('cpu id= title="open id=x');
    expect(r.diagnostics.map((d) => d.message)).toEqual([
      'malformed attribute `cpu`; expected key=value',
      '`id` has no value',
      'unterminated quoted value for `title`',
    ]);
  });

  it('never treats prototype names as known keys', () => {
    expect(read('constructor=x').diagnostics.map((d) => d.code)).toEqual(['DL0101']);
  });

  it('accepts durations in ms and s within range', () => {
    expect(durationValue(0, 5000).parse('0ms')).toBe(0);
    expect(durationValue(100, 10_000).parse('900ms')).toBe(900);
    expect(durationValue(100, 10_000).parse('99ms')).toBeUndefined();
    expect(durationValue(100, 10_000).parse('1,5s')).toBeUndefined();
  });
});

describe('front matter (grammar §2)', () => {
  const fm = (...lines: string[]) =>
    readFrontMatter(scan(['---', ...lines, '---', ''].join('\n')).frontMatter);

  it('reads theme: light or dark, quoted or not', () => {
    expect(fm('theme: dark').frontMatter).toEqual({ theme: 'dark' });
    expect(fm('title: Notes', "theme: 'light'").frontMatter).toEqual({ theme: 'light' });
  });

  it('ignores unknown keys and YAML structures silently', () => {
    const r = fm('tags:', '  - revision', 'aliases: [a, b]');
    expect(r).toEqual({ frontMatter: {}, diagnostics: [] });
  });

  it('reports reserved theme names (DL0105) and an empty theme (DL0104)', () => {
    expect(fm('theme: ocean').diagnostics.map((d) => [d.code, d.span.start.line])).toEqual([['DL0105', 2]]);
    expect(fm('theme:').diagnostics.map((d) => d.code)).toEqual(['DL0104']);
  });

  it('reads diagram-style (D-120): known names in any case, the first one wins', () => {
    expect(fm('diagram-style: blueprint').frontMatter).toEqual({ diagramStyle: 'blueprint' });
    expect(fm('theme: dark', "diagram-style: 'Classic'").frontMatter).toEqual({
      theme: 'dark',
      diagramStyle: 'classic',
    });
    expect(fm('diagram-style: blueprint', 'diagram-style: classic').frontMatter).toEqual({
      diagramStyle: 'blueprint',
    });
  });

  it('reports an unknown diagram style (DL0110, info) and an empty one (DL0104)', () => {
    const r = fm('diagram-style: neon');
    expect(r.frontMatter).toEqual({});
    expect(r.diagnostics.map((d) => [d.code, d.severity, d.span.start.line])).toEqual([
      ['DL0110', 'info', 2],
    ]);
    expect(r.diagnostics[0]?.suggestion).toBe('use `diagram-style: classic` or `diagram-style: blueprint`');
    expect(fm('diagram-style:').diagnostics.map((d) => d.code)).toEqual(['DL0104']);
  });

  it('handles a document without front matter', () => {
    expect(readFrontMatter(undefined)).toEqual({ frontMatter: {}, diagnostics: [] });
  });
});
