/**
 * The single-file page (WBS 7.2.1, FR-84, FR-87, D-041, D-110): the compiled document in a
 * complete HTML page with the stylesheet, fonts and runtime inlined, and a Content Security
 * Policy that allows exactly that inline style and script by their SHA-256 hashes.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

export interface Assets {
  /** The stylesheet, with its fonts as `data:` URLs (or none, with system fonts). */
  readonly css: string;
  /** The browser runtime. */
  readonly js: string;
}

/** Reads the built runtime assets from `dir` and inlines the fonts into the stylesheet. */
export function loadAssets(dir: URL, systemFonts: boolean): Assets {
  const read = (name: string): string => readFileSync(new URL(name, dir), 'utf8');
  const sheet = read(systemFonts ? 'dialect-system-fonts.css' : 'dialect.css');
  const css = sheet.replace(/url\('fonts\/([a-z0-9-]+\.woff2)'\)/g, (_, file: string) => {
    const data = readFileSync(new URL(`fonts/${file}`, dir)).toString('base64');
    return `url(data:font/woff2;base64,${data})`;
  });
  if (/url\((?!data:)/.test(css)) throw new Error('the stylesheet refers to a file that cannot be inlined');
  return {
    css: systemFonts ? css : fontLicence(dir) + css.replace(', see fonts/ */', ', see above */'),
    js: read('dialect.js'),
  };
}

/**
 * The OFL asks that each copy of the fonts carries their copyright notices and the licence
 * (FR-87). A single file has no fonts/ folder, so they go in a comment at the top of the
 * stylesheet: the three notices, then the licence text, which is the same for all three.
 */
function fontLicence(dir: URL): string {
  const files = [
    'OFL-source-serif-4.txt',
    'OFL-atkinson-hyperlegible-next.txt',
    'OFL-atkinson-hyperlegible-mono.txt',
  ];
  const texts = files.map((f) => readFileSync(new URL(`fonts/${f}`, dir), 'utf8').replace(/\r\n/g, '\n'));
  const notices = texts.map((t) => t.split('\n')[0] ?? '');
  const licence = (texts[0] ?? '').split('\n').slice(1).join('\n').trim();
  const comment = `/* Fonts in this stylesheet:\n${notices.join('\n')}\n\n${licence}\n*/\n`;
  if (comment.slice(2, -4).includes('*/')) throw new Error('a font licence contains */');
  return comment;
}

export interface PageOptions {
  readonly title: string;
  readonly lang?: string;
}

/**
 * The page. `body` is the core's output (already escaped and sanitised); `title` is plain text.
 *
 * The CSP: nothing loads from anywhere (`default-src 'none'`), except the one inline script and
 * stylesheet (by hash), fonts and images from `data:` URLs, and images the author links to.
 */
export function singleFilePage(body: string, assets: Assets, options: PageOptions): string {
  const script = guard(assets.js, 'script');
  const style = guard(assets.css, 'style');
  const csp = [
    "default-src 'none'",
    `script-src '${sha256(script)}'`,
    `style-src '${sha256(style)}'`,
    'font-src data:',
    "img-src 'self' data: https:",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
  return `<!doctype html>
<html lang="${escapeAttr(options.lang ?? 'en')}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="generator" content="Dialect">
<title>${escapeText(options.title)}</title>
<style>${style}</style>
</head>
<body>
<main class="dl-document">
${body}</main>
<script>${script}</script>
</body>
</html>
`;
}

/** The page title: the document's first level-1 heading as text, or else the fallback. */
export function pageTitle(html: string, fallback: string): string {
  const h1 = /<h1\b[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1];
  const text =
    h1 === undefined
      ? ''
      : decode(h1.replace(/<[^>]*>/g, ''))
          .replace(/\s+/g, ' ')
          .trim();
  return text === '' ? fallback : text;
}

const sha256 = (text: string): string =>
  `sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}`;

/** An inline script or style must not contain its own end tag (it is our code, but check). */
function guard(text: string, tag: 'script' | 'style'): string {
  if (new RegExp(`</${tag}`, 'i').test(text)) throw new Error(`the inlined ${tag} contains </${tag}`);
  return text;
}

const escapeText = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeAttr = (s: string): string => escapeText(s).replace(/"/g, '&quot;');

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#x27': "'" };
const decode = (s: string): string =>
  s.replace(/&(amp|lt|gt|quot|#39|#x27);/g, (_, name: string) => ENTITIES[name] ?? '');
