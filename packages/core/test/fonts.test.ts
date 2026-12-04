/**
 * Fonts (WBS 4.1.1, FR-87, NFR-13): every self-hosted subset covers the characters the design
 * promises (design-system.md §2: Latin, Latin-1, punctuation, arrows) and every character the
 * renderer and runtime write themselves; each font ships with its OFL licence.
 *
 * Reads each WOFF2 file's `cmap` with a small reader (brotli from node:zlib), so no font tool is
 * needed: `cmap` is never transformed in WOFF2, only compressed.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { ADVANCES_400, ADVANCES_600 } from '../src/diagram/font-metrics.js';

const FONTS = new URL('../styles/fonts/', import.meta.url);

/** WOFF2 known-table tags, in the order of the spec's flag values. */
const KNOWN =
  (
    'cmap head hhea hmtx maxp name OS/2 post cvt  fpgm glyf loca prep CFF  VORG EBDT EBLC gasp ' +
    'hdmx kern LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT CBLC COLR CPAL SVG  sbix ' +
    'acnt avar bdat bloc bsln cvar fdsc feat fmtx fvar gvar hsty just lcar mort morx opbd prop trak Zapf ' +
    'Silf Glat Gloc Feat Sill'
  )
    .match(/.{4}\s?/g)
    ?.map((t) => t.slice(0, 4)) ?? [];

/** The code points a WOFF2 font maps to a glyph. */
function woff2Coverage(buf: Buffer): Set<number> {
  expect(buf.toString('latin1', 0, 4)).toBe('wOF2');
  const numTables = buf.readUInt16BE(12);
  let p = 48;
  const base128 = (): number => {
    let v = 0;
    for (let i = 0; i < 5; i++) {
      const b = buf[p++] as number;
      v = v * 128 + (b & 0x7f);
      if (!(b & 0x80)) return v;
    }
    throw new Error('bad UIntBase128');
  };
  const tables: { tag: string; length: number }[] = [];
  for (let i = 0; i < numTables; i++) {
    const flags = buf[p++] as number;
    let tag = KNOWN[flags & 0x3f] as string;
    if ((flags & 0x3f) === 0x3f) {
      tag = buf.toString('latin1', p, p + 4);
      p += 4;
    }
    const version = flags >> 6;
    let length = base128();
    const transformed = tag === 'glyf' || tag === 'loca' ? version !== 3 : version !== 0;
    if (transformed) length = base128();
    tables.push({ tag, length });
  }
  const data = brotliDecompressSync(buf.subarray(p));
  let at = 0;
  let cmap: Buffer | undefined;
  for (const t of tables) {
    if (t.tag === 'cmap') cmap = data.subarray(at, at + t.length);
    at += t.length;
  }
  if (!cmap) throw new Error('no cmap');
  const c = cmap;
  const covered = new Set<number>();
  const n = c.readUInt16BE(2);
  for (let i = 0; i < n; i++) {
    const offset = c.readUInt32BE(4 + i * 8 + 4);
    const format = c.readUInt16BE(offset);
    if (format === 12) {
      const groups = c.readUInt32BE(offset + 12);
      for (let g = 0; g < groups; g++) {
        const o = offset + 16 + g * 12;
        for (let cp = c.readUInt32BE(o); cp <= c.readUInt32BE(o + 4); cp++) covered.add(cp);
      }
    } else if (format === 4) {
      const segX2 = c.readUInt16BE(offset + 6);
      const ends = offset + 14;
      const starts = ends + segX2 + 2;
      const deltas = starts + segX2;
      const ranges = deltas + segX2;
      for (let s = 0; s < segX2; s += 2) {
        const end = c.readUInt16BE(ends + s);
        const start = c.readUInt16BE(starts + s);
        const delta = c.readUInt16BE(deltas + s);
        const range = c.readUInt16BE(ranges + s);
        for (let cp = start; cp <= end && cp !== 0xffff; cp++) {
          let glyph: number;
          if (range === 0) glyph = (cp + delta) & 0xffff;
          else {
            glyph = c.readUInt16BE(ranges + s + range + 2 * (cp - start));
            if (glyph !== 0) glyph = (glyph + delta) & 0xffff;
          }
          if (glyph !== 0) covered.add(cp);
        }
      }
    }
  }
  return covered;
}

/** `20-7E,A0-FF` style ranges → code points. */
const parse = (ranges: string): number[] =>
  ranges.split(',').flatMap((r) => {
    const [a, b = a] = r.split('-').map((h) => parseInt(h, 16)) as [number, number?];
    return Array.from({ length: (b as number) - a + 1 }, (_, k) => a + k);
  });

/** What every face covers (design-system.md §2). */
const ALL = parse('20-7E,A0-AC,AE-B4,B6-FF,2013-2014,2018-201A,201C-201E,2022,2026,2039-203A,20AC,2212');
/** What only the serif covers: the Atkinson sources have no arrows, primes, check mark, soft hyphen or micro sign. */
const SERIF_ONLY = parse('AD,B5,2032-2033,2190-2193,2713');
/**
 * Characters Dialect writes or promises that no face has: the browser draws them from a system
 * font. U+2194 is in step lists; U+2717 (ballot x) is a table symbol (FR-40, A3-04).
 */
const NO_FACE = new Set(parse('2194,2717'));
/** Table symbols the design promises (design-system.md §6, FR-40): check mark and ballot x. */
const TABLE_SYMBOLS = parse('2713,2717');

const FACES: Record<string, { licence: string; serif: boolean }> = {
  'source-serif-4-roman.woff2': { licence: 'OFL-source-serif-4.txt', serif: true },
  'source-serif-4-italic.woff2': { licence: 'OFL-source-serif-4.txt', serif: true },
  'atkinson-hyperlegible-next.woff2': { licence: 'OFL-atkinson-hyperlegible-next.txt', serif: false },
  'atkinson-hyperlegible-mono.woff2': { licence: 'OFL-atkinson-hyperlegible-mono.txt', serif: false },
};

const missing = (covered: Set<number>, wanted: number[]): string[] =>
  wanted.filter((cp) => !covered.has(cp)).map((cp) => `U+${cp.toString(16).toUpperCase()}`);

describe('font subsets (FR-87)', () => {
  it('are exactly the four faces of the design', () => {
    expect(
      readdirSync(FONTS)
        .filter((f) => f.endsWith('.woff2'))
        .sort(),
    ).toEqual(Object.keys(FACES).sort());
  });

  it.each(Object.entries(FACES))('%s covers its character set and ships its OFL licence', (file, face) => {
    const covered = woff2Coverage(readFileSync(new URL(file, FONTS)));
    expect(missing(covered, ALL)).toEqual([]);
    if (face.serif) expect(missing(covered, SERIF_ONLY)).toEqual([]);
    const licence = readFileSync(new URL(face.licence, FONTS), 'utf8');
    expect(licence).toContain('SIL OPEN FONT LICENSE Version 1.1');
  });

  it('covers every character the renderer and runtime write, except the known gaps', () => {
    const serif = woff2Coverage(readFileSync(new URL('source-serif-4-roman.woff2', FONTS)));
    const dirs = ['../src/render/', '../src/runtime/'].map((d) => new URL(d, import.meta.url));
    const written = new Set<number>();
    for (const dir of dirs) {
      for (const name of readdirSync(dir).filter((n) => n.endsWith('.ts'))) {
        // Code only: comments may say anything.
        const code = readFileSync(new URL(name, dir), 'utf8')
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/^\s*\/\/.*$/gm, '');
        for (const ch of code)
          if ((ch.codePointAt(0) as number) > 0x7e) written.add(ch.codePointAt(0) as number);
      }
    }
    expect(written.size).toBeGreaterThan(0);
    expect(
      missing(
        serif,
        [...written].filter((cp) => !NO_FACE.has(cp)),
      ),
    ).toEqual([]);
  });

  it('draws the table symbols in the prose face, except the known gaps (FR-40, A3-04)', () => {
    const serif = woff2Coverage(readFileSync(new URL('source-serif-4-roman.woff2', FONTS)));
    const covered = TABLE_SYMBOLS.filter((cp) => serif.has(cp));
    expect(covered).toEqual(TABLE_SYMBOLS.filter((cp) => !NO_FACE.has(cp)));
  });

  it('has a diagram width table for exactly the characters of the UI face (WBS 5.2.1)', () => {
    // Rebuilding the subsets without rerunning scripts/font-metrics.py fails here.
    const ui = woff2Coverage(readFileSync(new URL('atkinson-hyperlegible-next.woff2', FONTS)));
    for (const table of [ADVANCES_400, ADVANCES_600]) {
      const covered = new Set<number>();
      for (const run of table.split(';')) {
        const [start, advances] = run.split(':') as [string, string];
        const first = parseInt(start, 16);
        advances.split(',').forEach((_, k) => covered.add(first + k));
      }
      expect([...covered].sort((a, b) => a - b)).toEqual([...ui].sort((a, b) => a - b));
    }
  });

  it('reads coverage correctly (self-test)', () => {
    const mono = woff2Coverage(readFileSync(new URL('atkinson-hyperlegible-mono.woff2', FONTS)));
    expect(mono.has(0x41)).toBe(true);
    expect(mono.has(0x2192)).toBe(false);
    expect(existsSync(new URL('subset-fonts.py', new URL('../../../scripts/', import.meta.url)))).toBe(true);
  });
});
