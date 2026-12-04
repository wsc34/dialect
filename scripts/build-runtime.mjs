// Bundles the browser runtime (WBS 3.1.2): packages/core/src/runtime/index.ts -> dist/runtime/dialect.js.
//
// Fails if the bundle pulls in anything outside packages/core/src/runtime/ (NFR-03: no runtime
// dependencies, and none of the build-time compiler), or contains code a strict CSP would block.
// The size budget (NFR-02) is checked by `pnpm check:size`.
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const RUNTIME_DIR = 'packages/core/src/runtime/';

const BANNED = [
  [/\beval\s*\(/, 'eval'],
  [/\bnew Function\b/, 'new Function'],
  // Every way to turn a string into markup (A2-14).
  [
    /\.(?:inner|outer)HTML\s*=|insertAdjacentHTML|document\.write|createContextualFragment|(?:set|parse)HTMLUnsafe|\bDOMParser\b|\bsrcdoc\b/,
    'HTML strings',
  ],
  [/\.style\.cssText|setAttribute\(\s*["']style["']/, 'inline styles'],
];

/** Bundles `entry`; returns the code and every rule it breaks. Exported for its test. */
export async function bundle(entry, allowedDir = RUNTIME_DIR) {
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    minify: true,
    format: 'iife',
    target: ['es2022', 'chrome111', 'firefox113', 'safari16.4'],
    legalComments: 'none',
    metafile: true,
    write: false,
  });
  const inputs = Object.keys(result.metafile.inputs);
  const problems = inputs
    .filter((input) => !input.replace(/\\/g, '/').startsWith(allowedDir))
    .map((input) => `imports ${input.replace(/\\/g, '/')} (only ${allowedDir} may be bundled)`);
  const code = result.outputFiles[0].text;
  for (const [pattern, why] of BANNED) {
    if (pattern.test(code)) problems.push(`contains ${why} (blocked by CSP or banned, D-041)`);
  }
  return { code, problems, modules: inputs.length };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { code, problems, modules } = await bundle(`${RUNTIME_DIR}index.ts`);
  if (problems.length) {
    for (const p of problems) console.error(`runtime: ${p}`);
    process.exit(1);
  }
  mkdirSync('packages/core/dist/runtime', { recursive: true });
  writeFileSync('packages/core/dist/runtime/dialect.js', `/* Dialect | MIT */\n${code}`);
  console.log(`runtime: ${modules} modules -> dist/runtime/dialect.js (${code.length} bytes)`);
}
