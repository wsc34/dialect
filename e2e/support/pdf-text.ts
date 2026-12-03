/**
 * Text of a PDF made by Chromium's `page.pdf()` (WBS 4.3.1, FR-92), with no PDF library: enough
 * of the format to read Skia's output. Streams are Flate-compressed; text is drawn with Type 0
 * fonts (two-byte glyph ids) or Type 3 fonts (one-byte codes, used for variable fonts), and each
 * font maps its codes to Unicode through its ToUnicode CMap. Returns the text in drawing order
 * with all whitespace removed: Skia places glyphs one by one, so spaces are positions, not
 * characters. Compare with `squash()`. Not a general PDF parser.
 */
import { inflateSync } from 'node:zlib';

interface PdfObject {
  readonly dict: string;
  readonly stream: Buffer | undefined;
}

interface Font {
  readonly map: Map<string, string>;
  /** Hex digits per code: 4 for Type 0 fonts, 2 for simple and Type 3 fonts. */
  readonly width: number;
}

function objects(pdf: Buffer): Map<number, PdfObject> {
  const text = pdf.toString('latin1');
  const out = new Map<number, PdfObject>();
  const re = /(\d+) 0 obj\s*([\s\S]*?)endobj/g;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const body = m[2] as string;
    const at = body.indexOf('stream');
    if (at < 0) {
      out.set(Number(m[1]), { dict: body, stream: undefined });
      continue;
    }
    const dict = body.slice(0, at);
    let start = m.index + m[0].indexOf(body) + at + 'stream'.length;
    if (text[start] === '\r') start++;
    if (text[start] === '\n') start++;
    const length = Number(/\/Length (\d+)/.exec(dict)?.[1] ?? 0);
    const raw = pdf.subarray(start, start + length);
    let stream: Buffer = raw;
    if (dict.includes('/FlateDecode')) {
      try {
        stream = inflateSync(raw);
      } catch {
        stream = Buffer.alloc(0);
      }
    }
    out.set(Number(m[1]), { dict, stream });
  }
  return out;
}

/** Code (upper-case hex) → text, from a ToUnicode CMap. */
function cmap(source: string): Map<string, string> {
  const map = new Map<string, string>();
  const utf16 = (hex: string): string =>
    String.fromCharCode(...(hex.match(/.{4}/g) ?? []).map((h) => parseInt(h, 16)));
  for (const block of source.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const [, src, dst] of (block[1] as string).matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) {
      map.set((src as string).toUpperCase(), utf16(dst as string));
    }
  }
  for (const block of source.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const [, lo, hi, dst] of (block[1] as string).matchAll(
      /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g,
    )) {
      const width = (lo as string).length;
      const start = parseInt(lo as string, 16);
      const base = parseInt(dst as string, 16);
      for (let g = start; g <= parseInt(hi as string, 16); g++) {
        map.set(g.toString(16).toUpperCase().padStart(width, '0'), String.fromCharCode(base + g - start));
      }
    }
  }
  return map;
}

/** A PDF string, `<hex>` or `(literal)`, as upper-case hex. */
function toHex(str: string): string {
  if (str.startsWith('<')) return str.slice(1, -1).toUpperCase();
  const BACKSLASH = String.fromCharCode(92);
  const escapes: Record<string, number> = { n: 10, r: 13, t: 9, b: 8, f: 12 };
  const body = str.slice(1, -1);
  const bytes: number[] = [];
  for (let i = 0; i < body.length; i++) {
    const ch = body[i] as string;
    if (ch !== BACKSLASH) {
      bytes.push(ch.charCodeAt(0));
      continue;
    }
    const octal = /^[0-7]{1,3}/.exec(body.slice(i + 1))?.[0];
    if (octal) {
      bytes.push(parseInt(octal, 8));
      i += octal.length;
    } else {
      const next = body[++i] ?? '';
      bytes.push(escapes[next] ?? next.charCodeAt(0));
    }
  }
  return bytes.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join('');
}

/** `<hex>` or `(literal)` strings, the literal ones with escapes and balanced parentheses. */
const STRING = /<[0-9a-fA-F]*>|\((?:[^()\\]|\\[\s\S])*\)/g;
const OPS = new RegExp(
  [
    /\/(\w+) [\d.]+ Tf/.source,
    `(${STRING.source}) ?Tj`,
    /\[((?:[^\]\\]|\\[\s\S])*)\] ?TJ/.source,
    /\/(\w+) Do/.source,
  ].join('|'),
  'g',
);

export function pdfText(pdf: Buffer): string {
  const objs = objects(pdf);
  const fontCache = new Map<number, Font>();
  const fontOf = (ref: number): Font => {
    let font = fontCache.get(ref);
    if (!font) {
      const dict = objs.get(ref)?.dict ?? '';
      const toUnicode = /\/ToUnicode (\d+) 0 R/.exec(dict)?.[1];
      const map = cmap(objs.get(Number(toUnicode))?.stream?.toString('latin1') ?? '');
      font = { map, width: /\/Subtype\s*\/Type0/.test(dict) ? 4 : 2 };
      fontCache.set(ref, font);
    }
    return font;
  };
  /** Font resource names → object numbers, from a dictionary or the object it refers to. */
  const fontsOf = (dict: string): Map<string, number> => {
    const names = new Map<string, number>();
    let fonts = /\/Font\s*<<([\s\S]*?)>>/.exec(dict)?.[1];
    if (fonts === undefined) {
      const ref = /\/Font (\d+) 0 R/.exec(dict)?.[1];
      fonts = ref ? (objs.get(Number(ref))?.dict ?? '') : '';
    }
    for (const [, name, ref] of fonts.matchAll(/\/(\w+) (\d+) 0 R/g)) names.set(name as string, Number(ref));
    return names;
  };
  const resourcesOf = (dict: string): string => {
    const ref = /\/Resources (\d+) 0 R/.exec(dict)?.[1];
    return ref ? (objs.get(Number(ref))?.dict ?? '') : dict;
  };

  const runs: string[] = [];
  const draw = (content: string, fonts: Map<string, number>, xobjects: Map<string, number>): void => {
    let font: Font = { map: new Map(), width: 4 };
    for (const m of content.matchAll(OPS)) {
      if (m[1] !== undefined) {
        font = fontOf(fonts.get(m[1]) ?? -1);
      } else if (m[4] !== undefined) {
        const ref = xobjects.get(m[4]);
        const form = ref === undefined ? undefined : objs.get(ref);
        if (form?.stream && form.dict.includes('/Form')) {
          const res = resourcesOf(form.dict);
          draw(form.stream.toString('latin1'), new Map([...fonts, ...fontsOf(res)]), xobjects);
        }
      } else {
        const strings = m[2] !== undefined ? [m[2]] : [...(m[3] as string).matchAll(STRING)].map((s) => s[0]);
        const unit = new RegExp(`.{${font.width}}`, 'g');
        let run = '';
        for (const str of strings) {
          for (const code of toHex(str).match(unit) ?? []) run += font.map.get(code) ?? '';
        }
        if (run) runs.push(run);
      }
    }
  };
  for (const obj of objs.values()) {
    if (!/\/Type\s*\/Page\b/.test(obj.dict)) continue;
    const res = resourcesOf(obj.dict);
    const xobjects = new Map<string, number>();
    const xo = /\/XObject\s*<<([\s\S]*?)>>/.exec(res)?.[1] ?? '';
    for (const [, name, ref] of xo.matchAll(/\/(\w+) (\d+) 0 R/g)) xobjects.set(name as string, Number(ref));
    const contents = /\/Contents (\d+) 0 R/.exec(obj.dict)?.[1];
    const stream = objs.get(Number(contents))?.stream;
    if (stream) draw(stream.toString('latin1'), fontsOf(res), xobjects);
  }
  return squash(runs.join(''));
}

/** Text without whitespace, for comparing with `pdfText`. */
export function squash(text: string): string {
  return text.replace(/\s+/g, '');
}
