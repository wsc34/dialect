// NFR-14 (WBS 8.3.1): every Must functional requirement is referenced from at least one page of
// the user documentation, and every relative link between those pages resolves. Run by
// `pnpm check`; the traceability matrix points here.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { spawnSync } from 'node:child_process';

const ignored = (path) => spawnSync('git', ['check-ignore', '-q', path]).status === 0;

/** The user documentation: what a reader of the library is pointed at. */
const PAGES = [
  'README.md',
  'docs/guide.md',
  'docs/api.md',
  'docs/theming.md',
  'docs/performance.md',
  'docs/contributing.md',
  ...readdirSync('docs/spec').map((f) => `docs/spec/${f}`),
  ...readdirSync('packages')
    .map((p) => `packages/${p}/README.md`)
    .filter(existsSync),
].filter((p) => p.endsWith('.md'));

const problems = [];
const text = new Map(PAGES.map((p) => [p, readFileSync(p, 'utf8')]));
const all = [...text.values()].join('\n');

const requirements = readFileSync('docs/requirements.md', 'utf8');
const must = [...requirements.matchAll(/^\| (FR-\d+) \| M \|/gm)].map((m) => m[1]);
for (const id of must)
  if (!new RegExp(`\\b${id}\\b`).test(all))
    problems.push(`${id} (Must) is not referenced from the user docs`);

for (const [page, body] of text) {
  for (const [, target] of body.matchAll(/\]\((?!https?:|mailto:|#)([^)\s#]+)(?:#[^)]*)?\)/g)) {
    const path = normalize(join(dirname(page), decodeURIComponent(target)));
    if (!existsSync(path)) problems.push(`${page}: broken link to ${target}`);
  }
}

// Every file the traceability matrix names as evidence exists (M7 audit A7-05): a path in
// backticks under one of the repository's folders, with any arguments or glob cut off.
const matrix = readFileSync('docs/traceability.md', 'utf8');
for (const [, named] of matrix.matchAll(/`((?:packages|e2e|scripts|docs|demo)\/[^`\s*]+)[^`]*`/g)) {
  if (named.includes('…')) continue; // shorthand in prose, not a path
  const path = named.replace(/\/$/, '');
  // Generated outputs (git-ignored, such as the perf figures) exist only after their run.
  if (!existsSync(path) && !ignored(path)) problems.push(`docs/traceability.md: ${path} does not exist`);
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`docs: ${must.length} Must requirements referenced from ${PAGES.length} pages; links resolve.`);
