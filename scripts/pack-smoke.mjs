// Packs the four packages as they would be published, installs the tarballs into an empty project,
// and uses each as a reader would (WBS 8.3.2): the core and both adapters render the reference
// sample, the runtime files resolve through the exports, the `dialect` command builds a page, and
// a TypeScript consumer type-checks against the published declarations. Run after `pnpm build`
// (`pnpm pack:smoke`; CI runs it). Needs the npm registry for the packages' own dependencies.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve('.');
const work = mkdtempSync(join(tmpdir(), 'dialect-pack-'));
const packs = join(work, 'packs');
const app = join(work, 'app');
mkdirSync(packs);
mkdirSync(app);
const pnpmEntry = process.env['npm_execpath'];
if (!pnpmEntry) throw new Error('Run this through pnpm: pnpm pack:smoke');
const [pnpm, pre] = /\.[cm]?js$/.test(pnpmEntry) ? [process.execPath, [pnpmEntry]] : [pnpmEntry, []];
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: 'pipe' });

try {
  for (const p of ['core', 'markdown-it', 'remark', 'cli'])
    run(pnpm, [...pre, 'pack', '--pack-destination', packs], join(root, 'packages', p));
  const tgz = Object.fromEntries(
    readdirSync(packs).map((f) => [
      f.replace(/-\d+\.\d+\.\d+.*\.tgz$/, ''),
      `file:${join(packs, f).replace(/\\/g, '/')}`,
    ]),
  );
  writeFileSync(
    join(app, 'package.json'),
    JSON.stringify({
      name: 'smoke',
      private: true,
      type: 'module',
      dependencies: {
        '@dialect-md/core': tgz['dialect-md-core'],
        '@dialect-md/markdown-it': tgz['dialect-md-markdown-it'],
        '@dialect-md/remark': tgz['dialect-md-remark'],
        '@dialect-md/cli': tgz['dialect-md-cli'],
        'markdown-it': '^15.0.3',
        unified: '^11.0.0',
        'remark-parse': '^11.0.0',
        'remark-gfm': '^4.0.0',
        'remark-rehype': '^11.0.0',
        'rehype-stringify': '^10.0.0',
      },
    }),
  );
  // The adapters' own `@dialect-md/core` dependency resolves to the packed core, not the registry.
  writeFileSync(
    join(app, 'pnpm-workspace.yaml'),
    `overrides:\n  '@dialect-md/core': '${tgz['dialect-md-core']}'\nnodeLinker: hoisted\n`,
  );
  run(pnpm, [...pre, 'install', '--ignore-scripts'], app);
  copyFileSync(join(root, 'demo/fixtures/aqa-7517.md'), join(app, 'notes.md'));
  writeFileSync(
    join(app, 'smoke.mjs'),
    `import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { compile } from '@dialect-md/core';
import MarkdownIt from 'markdown-it';
import dialectMd from '@dialect-md/markdown-it';
import { dialect as dialectRemark } from '@dialect-md/remark';
const src = readFileSync('notes.md', 'utf8');
const md = new MarkdownIt();
const outputs = {
  core: compile(src, { renderBlocks: (m) => md.render(m) }).html,
  'markdown-it': new MarkdownIt().use(dialectMd).render(src),
  remark: dialectRemark(src).html,
};
for (const [name, html] of Object.entries(outputs))
  for (const tag of ['<dl-tree', '<dl-page', '<dl-diagram', '<dl-animation'])
    if (!html.includes(tag)) throw new Error(name + ' rendered no ' + tag);
const require = createRequire(import.meta.url);
for (const a of ['@dialect-md/core/dialect.js', '@dialect-md/core/dialect.css', '@dialect-md/core/fonts/source-serif-4-roman.woff2']) require.resolve(a);
console.log('imports: core, markdown-it and remark render the reference sample; runtime files resolve');
`,
  );
  console.log(run(process.execPath, ['smoke.mjs'], app).trim());
  // A bundler keeps the runtime: it is imported only for its side effect (M7 audit A7-02).
  writeFileSync(join(app, 'entry.js'), "import '@dialect-md/core/dialect.js';\n");
  const { build } = await import(pathToFileURL(join(root, 'node_modules/esbuild/lib/main.js')).href);
  const bundled = await build({
    entryPoints: [join(app, 'entry.js')],
    bundle: true,
    write: false,
    logLevel: 'silent',
    absWorkingDir: app,
  });
  const text = bundled.outputFiles[0].text;
  if (!text.includes('dl-tree')) throw new Error(`esbuild dropped the runtime: ${text.length} bytes`);
  console.log(`bundler: esbuild keeps the runtime (${Math.round(text.length / 1024)} KB)`);
  const bin = join(app, 'node_modules', '@dialect-md', 'cli', 'bin', 'dialect.js');
  run(process.execPath, [bin, 'build', 'notes.md', '-o', 'out.html'], app);
  console.log(`cli: ${run(process.execPath, [bin, '--version'], app).trim()} built out.html`);
  writeFileSync(
    join(app, 'types.ts'),
    `import { compile, type CompileResult, type Diagnostic } from '@dialect-md/core';
import dialect, { type DialectOptions } from '@dialect-md/markdown-it';
import { dialect as remark, type DialectRemarkOptions } from '@dialect-md/remark';
const r: CompileResult = compile('x', { renderBlocks: (m: string) => m });
const d: readonly Diagnostic[] = r.diagnostics;
const o: DialectOptions = { file: 'a.md', onDiagnostics: (ds) => void ds.length };
const ro: DialectRemarkOptions = { allowDangerousHtml: false };
void [d, o, dialect, remark, ro];
`,
  );
  run(
    process.execPath,
    [
      join(root, 'node_modules/typescript/bin/tsc'),
      '--noEmit',
      '--strict',
      '--module',
      'nodenext',
      '--moduleResolution',
      'nodenext',
      '--skipLibCheck',
      'types.ts',
    ],
    app,
  );
  console.log('types: a strict TypeScript consumer type-checks');
} catch (error) {
  console.error(String(error.stdout ?? ''), String(error.stderr ?? ''), error.message);
  process.exitCode = 1;
} finally {
  rmSync(work, { recursive: true, force: true });
}
