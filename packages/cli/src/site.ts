/**
 * Site mode (WBS 7.2.2, FR-85, D-111): every `.md` file under a folder becomes an `.html` page at
 * the same relative path, the runtime files are written once to `_dialect/`, images are copied
 * across, and relative links between the Markdown files are rewritten to the pages.
 */
import { cpSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, posix, relative, sep } from 'node:path';

/** The folder in the output that holds the shared runtime files. */
export const ASSETS_DIR = '_dialect';

/** Images an author's pages may show; copied so relative image links keep working. */
const IMAGE = /\.(?:png|jpe?g|gif|webp|avif|svg)$/i;

export interface SiteFiles {
  /** Markdown files, as relative paths with `/`. */
  readonly pages: readonly string[];
  /** Image files to copy, as relative paths with `/`. */
  readonly images: readonly string[];
}

/**
 * The files to build under `inDir`, sorted. Hidden files and folders, `node_modules` and the
 * output folder (if it is inside the input) are left out.
 */
export function findFiles(inDir: string, outDir: string): SiteFiles {
  const skipOut = relative(inDir, outDir);
  const inside = skipOut !== '' && !skipOut.startsWith('..') && !isAbsolute(skipOut);
  const pages: string[] = [];
  const images: string[] = [];
  for (const entry of readdirSync(inDir, { recursive: true, encoding: 'utf8' }).sort()) {
    const parts = entry.split(sep);
    if (parts.some((p) => p.startsWith('.') || p === 'node_modules')) continue;
    if (inside && (entry === skipOut || entry.startsWith(skipOut + sep))) continue;
    const path = parts.join('/');
    if (/\.md$/i.test(path) && statSync(join(inDir, entry)).isFile()) pages.push(path);
    else if (IMAGE.test(path) && statSync(join(inDir, entry)).isFile()) images.push(path);
  }
  return { pages, images };
}

/** `notes/a.md` -> `notes/a.html`. */
export const pagePath = (md: string): string => md.replace(/\.md$/i, '.html');

/** The relative URL from a page to the shared runtime folder, e.g. `../_dialect/`. */
export const assetsHref = (md: string): string => '../'.repeat(md.split('/').length - 1) + `${ASSETS_DIR}/`;

/**
 * Rewrites relative links to other Markdown files of the site so they point at their pages:
 * `href="b.md#part"` becomes `href="b.html#part"`. Only links that resolve to a page being built
 * change; absolute URLs, fragments and links to anything else are left as they are.
 */
export function rewriteLinks(html: string, from: string, pages: ReadonlySet<string>): string {
  return html.replace(
    /(<a\b[^>]*?\shref=")([^"]*)(")/g,
    (whole, open: string, href: string, close: string) => {
      if (/^(?:[a-z][a-z0-9+.-]*:|\/|#|\?)/i.test(href)) return whole;
      const cut = href.search(/[?#]/);
      const path = cut === -1 ? href : href.slice(0, cut);
      if (!/\.md$/i.test(path)) return whole;
      let decoded: string;
      try {
        decoded = decodeURIComponent(path.replace(/&amp;/g, '&'));
      } catch {
        return whole;
      }
      const target = posix.normalize(posix.join(posix.dirname(from), decoded));
      if (!pages.has(target)) return whole;
      return open + pagePath(path) + (cut === -1 ? '' : href.slice(cut)) + close;
    },
  );
}

/** Writes the shared runtime files to `outDir/_dialect/` (FR-85, FR-87). */
export function writeAssets(assets: URL, outDir: string, systemFonts: boolean): void {
  const to = join(outDir, ASSETS_DIR);
  mkdirSync(to, { recursive: true });
  cpSync(new URL('dialect.js', assets), join(to, 'dialect.js'));
  if (systemFonts) {
    cpSync(new URL('dialect-system-fonts.css', assets), join(to, 'dialect.css'));
  } else {
    cpSync(new URL('dialect.css', assets), join(to, 'dialect.css'));
    cpSync(new URL('fonts/', assets), join(to, 'fonts'), { recursive: true }); // with the OFL texts
  }
}

/** Writes `text` to `outDir/rel`, making folders as needed. */
export function writePage(outDir: string, rel: string, text: string): void {
  const file = join(outDir, ...rel.split('/'));
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}
