/**
 * The `dialect` command (WBS 7.2.1; FR-16, FR-84, FR-87; D-110).
 *
 *     dialect build notes.md [-o notes.html] [--system-fonts]
 *
 * `main` does the work and returns the exit code; `bin.ts` connects it to the process. Exit codes:
 * 0 built (warnings and info do not fail a build, FR-16); 2 usage, input/output or Markdown
 * engine failure (A1-20). `--strict` (exit 1 on errors) arrives in WBS 7.2.3.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { countBySeverity, formatDiagnostics, type Diagnostic } from '@dialect-md/core';
import { markdownHost } from './host.js';
import { loadAssets, pageTitle, singleFilePage } from './page.js';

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

Builds a Dialect Markdown file into one self-contained HTML file.

Options:
  -o, --out <file>   Output file (default: the input with .html; "-" for stdout)
  --system-fonts     Use system fonts instead of inlining the bundled ones
  -h, --help         Show this help
  -v, --version      Show the version
`;

export function main(argv: readonly string[], io: Io): number {
  let args;
  try {
    args = parseArgs({
      args: [...argv],
      allowPositionals: true,
      strict: true,
      options: {
        out: { type: 'string', short: 'o' },
        'system-fonts': { type: 'boolean' },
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
  if (rest.length > 0) return usage(io, `one input file at a time (got ${positionals.length - 1})`);

  const inPath = resolve(io.cwd, input);
  const toStdout = values.out === '-';
  const outPath = toStdout
    ? '-'
    : resolve(io.cwd, values.out ?? input.slice(0, input.length - extname(input).length) + '.html');
  if (outPath === inPath) return fail(io, `the output would overwrite the input: ${input}`);
  const name = basename(input);

  let source: string;
  try {
    source = readFileSync(inPath, 'utf8');
  } catch (error) {
    return fail(io, `cannot read ${input}: ${ioMessage(error)}`);
  }

  let diagnostics: readonly Diagnostic[] = [];
  let body: string;
  try {
    const md = markdownHost({ file: name, onDiagnostics: (d) => (diagnostics = d) });
    body = md.render(source.startsWith('\u{FEFF}') ? source.slice(1) : source); // a byte-order mark
  } catch (error) {
    // The core passes on errors thrown by the Markdown engine itself (A1-20).
    return fail(io, `the Markdown engine failed on ${input}: ${message(error)}`);
  }
  if (diagnostics.length > 0) io.stderr(formatDiagnostics(diagnostics, input) + '\n');

  let page: string;
  try {
    const assets = loadAssets(io.assets, values['system-fonts'] === true);
    page = singleFilePage(body, assets, { title: pageTitle(body, name.replace(/\.[^.]*$/, '')) });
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
      return fail(io, `cannot write ${values.out ?? outPath}: ${ioMessage(error)}`);
    }
  }
  const counts = countBySeverity(diagnostics);
  const where = toStdout ? 'stdout' : relative(io.cwd, outPath);
  io.stderr(
    `dialect: built ${where} (${counts.error} errors, ${counts.warning} warnings, ${counts.info} info)\n`,
  );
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
