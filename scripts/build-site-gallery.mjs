// The public demo gallery (WBS 7.3.1, 7.3.2; FR-88; D-114, D-116), built by the CLI: an index page
// and one page per sample, each showing the rendered sample and then its Markdown source. The
// edge cases are a second build with --dev, into dist/gallery/edge-cases/. The pages are
// generated into dist/gallery-src/ and built with `dialect build --site --strict` into
// dist/gallery/, which WBS 7.3.3 deploys. Run `pnpm build` first (`pnpm gallery:site` does both).
//
// The developer harness demo/index.html (scripts/build-gallery.mjs) stays: the browser tests use it.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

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

/** The edge cases of brief §8 (WBS 7.3.2): [fixture, title, what it shows]. Built with --dev. */
const EDGE_CASES = [
  [
    'orphan-page',
    'A page with no matching node',
    'The page is shown where it was written, collapsed, and the diagnostic suggests the nearest title.',
  ],
  [
    'duplicate-pages',
    'Duplicate titles',
    'The first page wins; the second is shown inline, so nothing is lost, with an error naming both lines.',
  ],
  [
    'animation-binding',
    'An animation pointing at a missing diagram',
    'A `for=` that names no diagram, a duplicate diagram id and an unknown element: each is reported with a suggestion, and the animation is shown as its readable steps.',
  ],
  [
    'routing',
    'An ambiguous route without `via`',
    'Two equally short routes: the error lists both and the first is used, so the animation still plays.',
  ],
  [
    'animation-edge-cases',
    'An empty step, and other animation slips',
    'An empty step pauses for one step; a missing step number, a backwards arrow and a computed value are each reported.',
  ],
  [
    'diagram-edge-cases',
    'Very long labels, and reserved syntax',
    'Long labels are kept in full; syntax reserved for later versions is ignored with a note, and a misspelt keyword is shown as written.',
  ],
  ['deep-tree', 'A deep tree', 'A tree more than five levels deep, in outline and chart form.'],
];

/** A code fence longer than any run of backticks in `text`. */
const fenceFor = (text) => '`'.repeat(Math.max(3, ...[...text.matchAll(/`+/g)].map((m) => m[0].length + 1)));

const read = (name) => readFileSync(new URL(`${name}.md`, fixtures), 'utf8').replace(/\r\n/g, '\n');

/** A sample's page: the sample, then its source, then a link back. */
const page = (source, intro, back) => {
  const fence = fenceFor(source);
  return `${source.trimEnd()}

---

## Markdown source

${intro} This is the file it was built from, exactly as written: it reads as ordinary Markdown without Dialect.

${fence}markdown
${source.trimEnd()}
${fence}

[Back to the gallery](${back})
`;
};

/**
 * The reference sample as any Markdown viewer shows it without Dialect (GitHub, an editor's
 * preview): its tree, diagram and animation fences become plain code blocks, and its `:::page`
 * fences plain lines of text, which is what a CommonMark renderer makes of them.
 */
const withoutDialect = (source) =>
  source
    .replace(/^(\s*`{3,})(tree|diagram|animation)\b.*$/gm, '$1text')
    .replace(/^(:{3,})/gm, (m) => '\\' + m);

const edgeSrc = new URL('../dist/gallery-edge-src/', import.meta.url);
const plainSrc = new URL('../dist/gallery-plain-src/', import.meta.url);
for (const dir of [src, edgeSrc, plainSrc]) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
}

for (const [name, , what] of SAMPLES)
  writeFileSync(new URL(`${name}.md`, src), page(read(name), what, 'index.md'));

const DEV = 'This page is built with `--dev`, so the panel at its top lists everything Dialect found.';
for (const [name, , what] of EDGE_CASES)
  writeFileSync(new URL(`${name}.md`, edgeSrc), page(read(name), `${what} ${DEV}`, '../index.html'));

const reference = read('aqa-7517');
writeFileSync(
  new URL('without-dialect.md', plainSrc),
  `${withoutDialect(reference).trimEnd()}

---

## Without Dialect

This is the reference sample as a Markdown viewer without Dialect shows it, for example on GitHub: the tree, diagram and animation are code blocks you can still read, the page is ordinary text, and every title, table cell and step is there. (Only the tables differ from a plain viewer: Dialect adds header markup for screen readers.) [The same file with Dialect](../aqa-7517.html).

[Back to the gallery](../index.html)
`,
);

writeFileSync(
  new URL('index.md', src),
  `# Dialect gallery

Dialect turns notes written in plain Markdown into collapsible trees, pop-out page cards, tables, diagrams and click-to-play animations. Each sample below is a page built by the \`dialect\` command from one Markdown file, with that file shown underneath.

${SAMPLES.map(([name, title, what]) => `- [${title}](${name}.md): ${what}`).join('\n')}

Everything works offline and under a strict Content Security Policy, by keyboard, with reduced motion, and in print. Without JavaScript, every page still reads as a document.

## Edge cases

Mistakes in a document never break the page: each broken part falls back to readable text, and the build says what went wrong and how to fix it. These pages are built with \`--dev\`, which shows those messages in a panel at the top.

${EDGE_CASES.map(([name, title]) => `- [${title}](edge-cases/${name}.html)`).join('\n')}
- [The reference sample without Dialect](edge-cases/without-dialect.html): how the file reads in any Markdown viewer.
`,
);

/** Runs the CLI; quiet when it works, everything when it does not. */
const dialect = (...args) => {
  try {
    execFileSync(process.execPath, ['packages/cli/bin/dialect.js', 'build', ...args], {
      stdio: ['ignore', 'ignore', 'pipe'],
      encoding: 'utf8',
    });
  } catch (error) {
    process.stderr.write(String(error.stderr ?? error));
    process.exit(1);
  }
};
/** The gallery's look: one of demo/gallery-styles/*.css (D-118). `--style name` overrides it. */
const STYLE_DEFAULT = 'notebook';
const flag = process.argv.indexOf('--style');
const style = flag > 0 ? process.argv[flag + 1] : STYLE_DEFAULT;
const outArg = process.argv.indexOf('--out');
const out = outArg > 0 ? process.argv[outArg + 1] : 'dist/gallery';
const styles = new URL('../demo/gallery-styles/', import.meta.url);
if (style.startsWith('_') || !readdirSync(styles).includes(`${style}.css`)) {
  console.error(`gallery: no style "${style}" in demo/gallery-styles/`);
  process.exit(2);
}

rmSync(new URL(`../${out}/`, import.meta.url), { recursive: true, force: true });
dialect('dist/gallery-src', '--site', '-o', out, '--strict');
dialect('dist/gallery-edge-src', '--site', '-o', `${out}/edge-cases`, '--dev');
// Not --dev: a panel saying "no problems" would be noise on a page about reading without Dialect.
dialect('dist/gallery-plain-src', '--site', '-o', `${out}/edge-cases`, '--strict');

/**
 * The gallery's frame, added to the pages the CLI built (its own markup, never author text): a
 * header bar, the sample and its source in two regions, and the gallery stylesheet beside
 * Dialect's (same origin, so the strict CSP allows it).
 */
const frame = (html, home, isIndex) => {
  let page = html
    .replace(
      /(<link rel="stylesheet" href="([^"]*)dialect\.css">)/,
      '$1\n<link rel="stylesheet" href="$2gallery.css">',
    )
    .replace(
      '<body>\n<main class="dl-document">\n',
      `<body class="g ${isIndex ? 'g-index' : 'g-page'}">\n<a class="g-skip" href="#main">Skip to the content</a>\n<header class="g-bar"><a class="g-home" href="${home}">Dialect <span>gallery</span></a></header>\n<main class="dl-document" id="main">\n`,
    );
  if (isIndex)
    return page
      .replace(/<ul>/g, '<ul class="g-cards">')
      .replace(/(<li><a [^>]*>[\s\S]*?<\/a>): ([\s\S]*?)<\/li>/g, '$1 <span class="g-what">$2</span></li>');
  const cut = page.lastIndexOf('<hr>\n<h2>');
  const end = page.lastIndexOf('</main>');
  if (cut < 0)
    return page
      .replace('<main class="dl-document" id="main">\n', '$&<div class="g-layout g-alone">\n')
      .replace('</main>', '</div>\n</main>');
  const start = page.indexOf('\n', page.indexOf('<main')) + 1;
  const sample = page.slice(start, cut);
  // The source panel scrolls, so keyboard users must be able to focus it (WCAG 2.1.1).
  const rest = page
    .slice(cut + '<hr>\n'.length, end)
    .replace(/^<h2>([^<]*)<\/h2>/, '<h2 id="source">$1</h2>')
    .replace(/<pre>/g, '<pre tabindex="0" aria-label="Markdown source">');
  return `${page.slice(0, start)}<div class="g-layout">\n<article class="g-sample">\n${sample}</article>\n<section class="g-source" aria-labelledby="source">\n${rest}</section>\n</div>\n${page.slice(end)}`;
};
const root = new URL(`../${out}/`, import.meta.url);
for (const [dir, home] of [
  ['', 'index.html'],
  ['edge-cases/', '../index.html'],
]) {
  const at = new URL(dir, root);
  const css = [
    readFileSync(new URL('_common.css', styles), 'utf8'),
    readFileSync(new URL(`${style}.css`, styles), 'utf8'),
  ];
  writeFileSync(new URL('_dialect/gallery.css', at), css.join('\n').replace(/^@import [^\n]*\n/m, ''));
  for (const name of readdirSync(at).filter((n) => n.endsWith('.html'))) {
    const file = new URL(name, at);
    writeFileSync(file, frame(readFileSync(file, 'utf8'), home, dir === '' && name === 'index.html'));
  }
}
console.log(
  `gallery: ${SAMPLES.length} samples and ${EDGE_CASES.length + 1} edge cases -> ${out}/ via dialect build --site, style ${style}`,
);
