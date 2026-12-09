// Builds the CLI (WBS 7.2.1): packages/cli/src/bin.ts -> packages/cli/dist/dialect.js, one ES
// module for Node with the core and the markdown-it adapter bundled in (markdown-it and
// sanitize-html stay dependencies), and the built runtime assets copied to
// packages/cli/dist/assets/. Run after the core's build (`pnpm build` does both).
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { build } from 'esbuild';

const runtime = new URL('../packages/core/dist/runtime/', import.meta.url);
const out = new URL('../packages/cli/dist/', import.meta.url);
const assets = ['dialect.js', 'dialect.css', 'dialect-system-fonts.css', 'fonts'];

for (const a of assets) {
  if (!existsSync(new URL(a, runtime))) throw new Error(`cli: missing ${a}; build the core first`);
}
const { version } = JSON.parse(
  readFileSync(new URL('../packages/cli/package.json', import.meta.url), 'utf8'),
);

rmSync(out, { recursive: true, force: true });
mkdirSync(new URL('assets/', out), { recursive: true });
const result = await build({
  entryPoints: ['packages/cli/src/bin.ts'],
  outfile: 'packages/cli/dist/dialect.js',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  external: ['markdown-it', 'sanitize-html'],
  define: { DIALECT_VERSION: JSON.stringify(version) },
  legalComments: 'none',
  banner: { js: '/* Dialect CLI | MIT */' },
  metafile: true,
});
// The bundle holds only Dialect's own code (THIRD_PARTY_NOTICES.md says so, WBS 8.3.2): anything
// from node_modules must stay external, installed with its own licence.
const foreign = Object.keys(result.metafile.inputs).filter((p) => !p.startsWith('packages/'));
if (foreign.length) throw new Error(`third-party code bundled into the CLI: ${foreign.join(', ')}`);
for (const a of assets) cpSync(new URL(a, runtime), new URL(`assets/${a}`, out), { recursive: true });
console.log('cli: packages/cli/src/bin.ts -> packages/cli/dist/dialect.js, runtime assets -> dist/assets/');
