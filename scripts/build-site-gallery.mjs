// The public demo gallery (WBS 7.3.1, FR-88, D-114), built by the CLI: an index page and one page
// per sample, each showing the rendered sample and then its Markdown source. The pages are
// generated into dist/gallery-src/ and built with `dialect build --site --strict` into
// dist/gallery/, which WBS 7.3.3 deploys. Run `pnpm build` first (`pnpm gallery:site` does both).
//
// The developer harness demo/index.html (scripts/build-gallery.mjs) stays: the browser tests use it.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const fixtures = new URL('../demo/fixtures/', import.meta.url);
const src = new URL('../dist/gallery-src/', import.meta.url);

/** The samples of brief §8, in order: [fixture, title, what it shows]. */
const SAMPLES = [
  [
    'aqa-7517',
    'AQA 7517 reference sample',
    'The full specification tree. Node 4.7 opens a card with text, a table and the CPU diagram, and its fetch animation plays on the diagram.',
  ],
  [
    'fetch-decode-execute',
    'Fetch, decode and execute',
    'One diagram with two animations: the fetch of an instruction and then its execution, each with its own tab and start state.',
  ],
  [
    'network-packet',
    'Network: a packet’s journey',
    'A packet hops from client to server through routers, and the reply chooses one of two equally short routes with `via`.',
  ],
  [
    'bubble-sort',
    'Bubble sort: one pass',
    'Two values swap places in one step and arrive together: the same primitives, away from processors.',
  ],
  [
    'pipeline',
    'Pipeline: stages of compilation',
    'A left-to-right flow diagram of the stages of a compiler.',
  ],
];

/** A code fence longer than any run of backticks in `text`. */
const fenceFor = (text) => '`'.repeat(Math.max(3, ...[...text.matchAll(/`+/g)].map((m) => m[0].length + 1)));

rmSync(src, { recursive: true, force: true });
mkdirSync(src, { recursive: true });

for (const [name, , what] of SAMPLES) {
  const source = readFileSync(new URL(`${name}.md`, fixtures), 'utf8').replace(/\r\n/g, '\n');
  const fence = fenceFor(source);
  const page = `${source.trimEnd()}

---

## Markdown source

${what} This is the file it was built from, exactly as written: it reads as ordinary Markdown without Dialect.

${fence}markdown
${source.trimEnd()}
${fence}

[Back to the gallery](index.md)
`;
  writeFileSync(new URL(`${name}.md`, src), page);
}

writeFileSync(
  new URL('index.md', src),
  `# Dialect gallery

Dialect turns notes written in plain Markdown into collapsible trees, pop-out page cards, tables, diagrams and click-to-play animations. Each sample below is a page built by the \`dialect\` command from one Markdown file, with that file shown underneath.

${SAMPLES.map(([name, title, what]) => `- [${title}](${name}.md): ${what}`).join('\n')}

Everything works offline and under a strict Content Security Policy, by keyboard, with reduced motion, and in print. Without JavaScript, every page still reads as a document.
`,
);

// Quiet when it works (only the summary line); everything when it does not (--strict fails on errors).
try {
  execFileSync(
    process.execPath,
    ['packages/cli/bin/dialect.js', 'build', 'dist/gallery-src', '--site', '-o', 'dist/gallery', '--strict'],
    { stdio: ['ignore', 'ignore', 'pipe'], encoding: 'utf8' },
  );
} catch (error) {
  process.stderr.write(String(error.stderr ?? error));
  process.exit(1);
}
console.log('gallery: demo/fixtures (5 samples) -> dist/gallery/ via dialect build --site');
