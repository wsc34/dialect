/**
 * The `dialect` command (WBS 7.2.1, 7.2.2; FR-16, FR-84, FR-85, FR-87; D-110, D-111).
 *
 *     dialect build notes.md [-o notes.html] [--system-fonts]
 *     dialect build notes/ --site -o site/ [--system-fonts]
 *     dialect build notes.md --watch [--port 4000]
 *
 * `main` does the work and returns the exit code; `bin.ts` connects it to the process. Exit codes:
 * 0 built (warnings and info never fail a build, FR-16); 1 built, but `--strict` and the documents
 * have errors; 2 usage, input/output or Markdown engine failure (A1-20). With `--watch`, `main`
 * returns the running watcher instead (WBS 7.2.4).
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import {
  countBySeverity,
  DIAGRAM_STYLES,
  formatDiagnostics,
  type DiagramStyle,
  type Diagnostic,
} from '@dialect-md/core';
import { markdownHost } from './host.js';
import { devPanel } from './dev.js';
import { loadAssets, pageTitle, singleFilePage, sitePage } from './page.js';
import {
  assetsHref,
  findFiles,
  outputClash,
  pagePath,
  rewriteLinks,
  writeAssets,
  writePage,
} from './site.js';
import { cleanSvg } from './svg.js';
import { startWatching, type Watching } from './watch.js';

export interface Io {
  readonly stdout: (text: string) => void;
  readonly stderr: (text: string) => void;
  /** Directory that relative paths are resolved against. */
  readonly cwd: string;
  /** Directory holding dialect.js, dialect.css, dialect-system-fonts.css and fonts/. */
  readonly assets: URL;
  readonly version: string;
}

export const USAGE = `Usage: dialect build <file.md> [options]
       dialect build <folder> --site -o <out folder> [options]

Builds Dialect Markdown into HTML: one self-contained file, or with --site a
static site with one page per .md file.

Options:
  -o, --out <path>   Output file (default: the input with .html; "-" for stdout),
                     or with --site the output folder (required)
  --site             Build every .md file in a folder into a site
  --system-fonts     Use system fonts instead of the bundled ones
  --strict           Exit with code 1 if any document has an error
  --dev              Show each page's diagnostics in a panel at its top
  --allow-html       Keep raw HTML, through an allowlist sanitiser
  --diagram-style <name>
                     Draw diagrams and tree charts as "classic" (default) or
                     "blueprint"; a document's own diagram-style: wins
  --watch            Rebuild on every change, with a preview that reloads itself
  --port <n>         Port for the --watch preview on 127.0.0.1 (default 4000)
  -h, --help         Show this help
  -v, --version      Show the version
`;

interface Options {
  readonly out: string | undefined;
  readonly site: boolean;
  readonly systemFonts: boolean;
  readonly strict: boolean;
  readonly dev: boolean;
  readonly allowHtml: boolean;
  readonly diagramStyle: DiagramStyle | undefined;
  readonly watch: boolean;
  readonly port: number;
}

export function main(argv: readonly string[], io: Io): number | Watching {
  let args;
  try {
    args = parseArgs({
      args: [...argv],
      allowPositionals: true,
      strict: true,
      options: {
        out: { type: 'string', short: 'o' },
        site: { type: 'boolean' },
        'system-fonts': { type: 'boolean' },
        strict: { type: 'boolean' },
        dev: { type: 'boolean' },
        'allow-html': { type: 'boolean' },
        'diagram-style': { type: 'string' },
        watch: { type: 'boolean' },
        port: { type: 'string' },
        help: { type: 'boolean', short: 'h' },
        version: { type: 'boolean', short: 'v' },
      },
    });
  } catch (error) {
    return usage(io, message(error));
  }
  const { values, positionals } = args;
  if (values.help) {
    io.stdout(USAGE);
    return 0;
  }
  if (values.version) {
    io.stdout(`dialect ${io.version}\n`);
    return 0;
  }
  const [command, input, ...rest] = positionals;
  if (command !== 'build')
    return usage(io, command === undefined ? 'no command' : `unknown command "${command}"`);
  if (input === undefined) return usage(io, 'no input file');
  if (rest.length > 0) return usage(io, `one input at a time (got ${positionals.length - 1})`);
  const style = values['diagram-style'];
  const diagramStyle = DIAGRAM_STYLES.find((s) => s === style);
  if (style !== undefined && diagramStyle === undefined)
    return usage(io, `--diagram-style takes ${DIAGRAM_STYLES.join(' or ')} (got "${style}")`);
  const options: Options = {
    out: values.out,
    site: values.site === true,
    systemFonts: values['system-fonts'] === true,
    strict: values.strict === true,
    dev: values.dev === true,
    allowHtml: values['allow-html'] === true,
    diagramStyle,
    watch: values.watch === true,
    port: values.port === undefined ? 4000 : Number(values.port),
  };
  if (!Number.isInteger(options.port) || options.port < 0 || options.port > 65535)
    return usage(io, `--port takes a port number (got "${values.port}")`);
  if (values.port !== undefined && !options.watch) return usage(io, '--port is for --watch');
  if (options.watch && options.out === '-') return usage(io, '--watch writes files; -o - is not allowed');

  let isDir: boolean;
  try {
    isDir = statSync(resolve(io.cwd, input)).isDirectory();
  } catch (error) {
    return fail(io, `cannot read ${input}: ${ioMessage(error)}`);
  }
  if (options.site) {
    if (!isDir) return usage(io, `--site builds a folder; ${input} is a file`);
    if (options.out === undefined || options.out === '-')
      return usage(io, '--site needs an output folder: -o <folder>');
    const out = options.out;
    const code = buildSite(input, out, options, io);
    if (!options.watch || code === 2) return code;
    const outDir = resolve(io.cwd, out);
    const start = existsSync(join(outDir, 'index.html')) ? 'index.html' : firstPage(outDir);
    return startWatching({
      input: resolve(io.cwd, input),
      inputIsDir: true,
      root: outDir,
      start,
      ignore: outDir,
      port: options.port,
      build: () => void buildSite(input, out, options, io),
      log: io.stderr,
    });
  }
  if (isDir) return usage(io, `${input} is a folder; add --site -o <folder> to build a site`);
  const code = buildFile(input, options, io);
  if (!options.watch || code === 2) return code;
  const outPath = resolve(io.cwd, outFile(input, options));
  return startWatching({
    input: resolve(io.cwd, input),
    inputIsDir: false,
    root: dirname(outPath),
    start: basename(outPath),
    only: basename(outPath),
    port: options.port,
    build: () => void buildFile(input, options, io),
    log: io.stderr,
  });
}

/** The single-file output path as given: `-o`, or the input with `.html`. */
const outFile = (input: string, options: Options): string =>
  options.out ?? input.slice(0, input.length - extname(input).length) + '.html';

/** The first page of a built site without an index.html, for the preview to open. */
function firstPage(outDir: string): string {
  const pages = readdirSync(outDir, { recursive: true, encoding: 'utf8' })
    .map((p) => p.split(sep).join('/'))
    .filter((p) => p.endsWith('.html') && !p.startsWith('_dialect/'))
    .sort();
  return pages[0] ?? '';
}

/** One self-contained page (WBS 7.2.1, FR-84). */
function buildFile(input: string, options: Options, io: Io): number {
  const inPath = resolve(io.cwd, input);
  const toStdout = options.out === '-';
  const outPath = toStdout ? '-' : resolve(io.cwd, outFile(input, options));
  if (outPath === inPath || sameFile(outPath, inPath))
    return fail(io, `the output would overwrite the input: ${input}`);

  const compiled = compileFile(inPath, input, options, io);
  if (typeof compiled === 'number') return compiled;

  let page: string;
  try {
    const assets = loadAssets(io.assets, options.systemFonts);
    const title = pageTitle(compiled.body, basename(input).replace(/\.[^.]*$/, ''));
    const body = options.dev
      ? devPanel(compiled.diagnostics, basename(inPath)) + compiled.body
      : compiled.body;
    page = singleFilePage(body, assets, { title });
  } catch (error) {
    return fail(io, `cannot load the runtime files: ${message(error)}`);
  }

  if (toStdout) {
    io.stdout(page);
  } else {
    try {
      mkdirSync(dirname(outPath), { recursive: true });
      writeFileSync(outPath, page);
    } catch (error) {
      return fail(io, `cannot write ${options.out ?? relative(io.cwd, outPath)}: ${ioMessage(error)}`);
    }
  }
  return done(io, toStdout ? 'stdout' : relative(io.cwd, outPath), compiled.diagnostics, options);
}

/** A static site (WBS 7.2.2, FR-85): one page per `.md` file, shared runtime files. */
function buildSite(input: string, out: string, options: Options, io: Io): number {
  const inDir = resolve(io.cwd, input);
  const outDir = resolve(io.cwd, out);
  if (outDir === inDir || sameFile(outDir, inDir))
    return fail(io, `the output folder would be the input folder: ${input}`);

  let files;
  try {
    files = findFiles(inDir, outDir);
  } catch (error) {
    return fail(io, `cannot read ${input}: ${ioMessage(error)}`);
  }
  if (files.pages.length === 0) return fail(io, `no .md files in ${input}`);
  const clash = outputClash(files);
  if (clash !== undefined) return fail(io, clash);

  const pages = new Set(files.pages);
  const all: Diagnostic[] = [];
  const built: [string, string][] = [];
  for (const md of files.pages) {
    const shown = relative(io.cwd, join(inDir, ...md.split('/'))) || md;
    const compiled = compileFile(join(inDir, ...md.split('/')), shown, options, io);
    if (typeof compiled === 'number') return compiled;
    all.push(...compiled.diagnostics);
    const body = rewriteLinks(compiled.body, md, pages, (href, page) =>
      io.stderr(
        `dialect: warning: ${shown}: the link "${href}" matches ${page} only if letter case is ignored; left as it is\n`,
      ),
    );
    const title = pageTitle(body, posixBase(md));
    const shownBody = options.dev ? devPanel(compiled.diagnostics, md) + body : body;
    built.push([pagePath(md), sitePage(shownBody, assetsHref(md), { title })]);
  }

  try {
    writeAssets(io.assets, outDir, options.systemFonts);
  } catch (error) {
    return fail(io, `cannot copy the runtime files: ${ioMessage(error)}`);
  }
  try {
    for (const [rel, page] of built) writePage(outDir, rel, page);
    for (const image of files.images) {
      const from = join(inDir, ...image.split('/'));
      const to = join(outDir, ...image.split('/'));
      if (!/\.svg$/i.test(image)) {
        mkdirSync(dirname(to), { recursive: true });
        cpSync(from, to);
        continue;
      }
      // An SVG can carry script that runs when it is opened on its own (A7-03): clean it first.
      const { svg, changed } = cleanSvg(readFileSync(from, 'utf8'));
      if (svg === undefined) {
        io.stderr(`dialect: warning: ${image}: not copied: nothing safe to keep in this SVG\n`);
        continue;
      }
      if (changed)
        io.stderr(`dialect: warning: ${image}: scripts, event handlers, links or animation removed\n`);
      mkdirSync(dirname(to), { recursive: true });
      writeFileSync(to, svg);
    }
  } catch (error) {
    return fail(io, `cannot write to ${out}: ${ioMessage(error)}`);
  }
  const where = `${built.length} ${built.length === 1 ? 'page' : 'pages'} in ${relative(io.cwd, outDir) || '.'}`;
  return done(io, where, all, options);
}

interface Compiled {
  readonly body: string;
  readonly diagnostics: readonly Diagnostic[];
}

/** Reads and compiles one file, printing its diagnostics; an exit code on failure. */
function compileFile(path: string, shown: string, options: Options, io: Io): Compiled | number {
  let source: string;
  try {
    source = readFileSync(path, 'utf8');
  } catch (error) {
    return fail(io, `cannot read ${shown}: ${ioMessage(error)}`);
  }
  let diagnostics: readonly Diagnostic[] = [];
  let body: string;
  try {
    const md = markdownHost(
      {
        file: basename(path),
        onDiagnostics: (d) => (diagnostics = d),
        ...(options.diagramStyle ? { diagramStyle: options.diagramStyle } : {}),
      },
      options.allowHtml,
    );
    body = md.render(source.startsWith('\u{FEFF}') ? source.slice(1) : source); // a byte-order mark
  } catch (error) {
    // The core passes on errors thrown by the Markdown engine itself (A1-20).
    return fail(io, `the Markdown engine failed on ${shown}: ${message(error)}`);
  }
  if (diagnostics.length > 0) io.stderr(formatDiagnostics(diagnostics, shown) + '\n');
  return { body, diagnostics };
}

const posixBase = (md: string): string => (md.split('/').pop() ?? md).replace(/\.md$/i, '');

function done(io: Io, where: string, diagnostics: readonly Diagnostic[], options: Options): number {
  const c = countBySeverity(diagnostics);
  io.stderr(`dialect: built ${where} (${c.error} errors, ${c.warning} warnings, ${c.info} info)\n`);
  if (options.strict && c.error > 0) {
    io.stderr(`dialect: --strict: failing because of ${c.error} ${c.error === 1 ? 'error' : 'errors'}\n`);
    return 1;
  }
  return 0;
}

function usage(io: Io, problem: string): number {
  io.stderr(`dialect: ${problem}\n\n${USAGE}`);
  return 2;
}

function fail(io: Io, problem: string): number {
  io.stderr(`dialect: error: ${problem}\n`);
  return 2;
}

/** One line, no control characters (messages can quote author text or paths). */
function message(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  // eslint-disable-next-line no-control-regex
  return text.replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ').trim();
}

function ioMessage(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === 'ENOENT') return 'no such file or directory';
  if (code === 'EISDIR') return 'it is a directory';
  if (code === 'EACCES' || code === 'EPERM') return 'permission denied';
  return message(error);
}

/**
 * `a` and `b` are one file or folder, however spelt (A6-02): on Windows and macOS `ERR.MD` is
 * `err.md`, and a link or a short name can reach it too. A path that does not exist is no clash.
 */
function sameFile(a: string, b: string): boolean {
  if (a === '-' || !existsSync(a) || !existsSync(b)) return false;
  const x = statSync(a, { bigint: true });
  const y = statSync(b, { bigint: true });
  return x.dev === y.dev && x.ino === y.ino;
}
