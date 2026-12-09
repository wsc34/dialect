/**
 * Site mode (WBS 7.2.2, FR-85, D-111): every `.md` file under a folder becomes an `.html` page at
 * the same relative path, the runtime files are written once to `_dialect/`, images are copied
 * across, and relative links between the Markdown files are rewritten to the pages.
 */
import { cpSync, lstatSync, mkdirSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, posix, relative, resolve } from 'node:path';

/** The folder in the output that holds the shared runtime files. */
export const ASSETS_DIR = '_dialect';

/** Images an author's pages may show; copied so relative image links keep working. */
export const IMAGE = /\.(?:png|jpe?g|gif|webp|avif|svg)$/i;

export interface SiteFiles {
  /** Markdown files, as relative paths with `/`. */
  readonly pages: readonly string[];
  /** Image files to copy, as relative paths with `/`. */
  readonly images: readonly string[];
}

/**
 * The files to build under `inDir`, sorted. Hidden files and folders, `node_modules` and the
 * output folder (if it is inside the input) are left out. So are symbolic links and Windows
 * junctions, and anything whose real path is outside the input (A6-01): a link would build or
 * copy, and so publish, a file the author never put in the folder.
 */
export function findFiles(inDir: string, outDir: string): SiteFiles {
  const root = realpathSync(inDir);
  const out = resolve(outDir);
  const pages: string[] = [];
  const images: string[] = [];
  const walk = (dir: string, parts: readonly string[]): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
      const full = join(dir, entry.name);
      if (entry.isSymbolicLink() || lstatSync(full).isSymbolicLink()) continue;
      if (!within(root, realpathSync(full))) continue;
      const rel = [...parts, entry.name];
      if (entry.isDirectory()) {
        if (resolve(full) !== out) walk(full, rel);
      } else if (entry.isFile()) {
        const path = rel.join('/');
        if (/\.md$/i.test(path)) pages.push(path);
        else if (IMAGE.test(path)) images.push(path);
      }
    }
  };
  walk(inDir, []);
  return { pages: pages.sort(), images: images.sort() };
}

/** `path` is `root` or inside it. */
const within = (root: string, path: string): boolean => {
  const rel = relative(root, path);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
};

/**
 * Why the files cannot be built as one site, or `undefined` (A6-11a). Two inputs that would be
 * written to one output path when letter case is ignored (`a.md` and `a.MD`, or `A.md` and
 * `a.md`) would replace each other on Windows or macOS, or on a host that ignores case, so the
 * build stops instead of silently keeping one. `_dialect/`, in any case, holds the runtime files.
 */
export function outputClash(files: SiteFiles): string | undefined {
  const seen = new Map<string, string>();
  for (const [input, output] of [
    ...files.pages.map((p) => [p, pagePath(p)] as const),
    ...files.images.map((i) => [i, i] as const),
  ]) {
    const key = output.toLowerCase();
    if (key.split('/')[0] === ASSETS_DIR)
      return `${input}: the ${ASSETS_DIR} folder is kept for the runtime files`;
    const other = seen.get(key);
    if (other !== undefined)
      return `${other} and ${input} would both be written to ${output} (letter case is ignored on many systems); rename one`;
    seen.set(key, input);
  }
  return undefined;
}

/** `notes/a.md` -> `notes/a.html`. */
export const pagePath = (md: string): string => md.replace(/\.md$/i, '.html');

/** The relative URL from a page to the shared runtime folder, e.g. `../_dialect/`. */
export const assetsHref = (md: string): string => '../'.repeat(md.split('/').length - 1) + `${ASSETS_DIR}/`;

/**
 * Rewrites relative links to other Markdown files of the site so they point at their pages:
 * `href="b.md#part"` becomes `href="b.html#part"`. Only links that resolve to a page being built
 * change; absolute URLs, fragments and links to anything else are left as they are. So are links
 * with an encoded slash (`sub%2Fb.md`): a server reads that as one file name, not a folder
 * (A6-11b). A link that names a page only if letter case is ignored (`SUB/B.MD` for `sub/b.md`)
 * is left too, since it breaks on a host that minds case, and `caseOnly` is told (A6-11c).
 */
export function rewriteLinks(
  html: string,
  from: string,
  pages: ReadonlySet<string>,
  caseOnly?: (href: string, page: string) => void,
): string {
  const byLowerCase = new Map([...pages].map((p) => [p.toLowerCase(), p]));
  return html.replace(
    /(<a\b[^>]*?\shref=")([^"]*)(")/g,
    (whole, open: string, href: string, close: string) => {
      if (/^(?:[a-z][a-z0-9+.-]*:|\/|#|\?)/i.test(href)) return whole;
      const cut = href.search(/[?#]/);
      const path = cut === -1 ? href : href.slice(0, cut);
      if (!/\.md$/i.test(path) || /%2f|%5c/i.test(path)) return whole;
      let decoded: string;
      try {
        decoded = decodeURIComponent(path.replace(/&amp;/g, '&'));
      } catch {
        return whole;
      }
      const target = posix.normalize(posix.join(posix.dirname(from), decoded));
      if (!pages.has(target)) {
        const page = byLowerCase.get(target.toLowerCase());
        if (page !== undefined) caseOnly?.(href, page);
        return whole;
      }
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
