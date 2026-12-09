// Licence allowlist (NFR-13, ADR 006). Uses pnpm's built-in licence report: no extra dependency.
// Shipped (production) dependencies must be on the strict list; dev-only tools may also be MPL-2.0.
import { execFileSync } from 'node:child_process';

const shipped = new Set([
  'MIT',
  'ISC',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'Apache-2.0',
  '0BSD',
  'BlueOak-1.0.0',
  'PSF-2.0', // D-054: argparse, via markdown-it
]);
const devOnly = new Set([...shipped, 'MPL-2.0']);

// Run pnpm without a shell: `npm_execpath` (set by `pnpm run`) is either pnpm's native
// executable or its JavaScript entry point, depending on how pnpm was installed.
const pnpmEntry = process.env['npm_execpath'];
if (!pnpmEntry) throw new Error('Run this through pnpm: pnpm check:licences');
const [cmd, pre] = /\.[cm]?js$/.test(pnpmEntry) ? [process.execPath, [pnpmEntry]] : [pnpmEntry, []];
const report = (prod) =>
  JSON.parse(
    // -r: every workspace package's dependencies, so the adapters' and the CLI's count as shipped.
    execFileSync(cmd, [...pre, '-r', 'licenses', 'list', '--json', ...(prod ? ['--prod'] : [])], {
      encoding: 'utf8',
    }) || '{}',
  );

let failures = 0;
for (const [label, prod, allowed] of [
  ['shipped', true, shipped],
  ['all (incl. dev)', false, devOnly],
]) {
  const byLicence = report(prod);
  const bad = Object.entries(byLicence).filter(([licence]) => !allowed.has(licence));
  const count = Object.values(byLicence).reduce((n, pkgs) => n + pkgs.length, 0);
  for (const [licence, pkgs] of bad) {
    failures++;
    console.error(`not allowed for ${label}: ${licence}: ${pkgs.map((p) => p.name).join(', ')}`);
  }
  console.log(`${label}: ${count} packages, licences: ${Object.keys(byLicence).join(', ') || 'none'}`);
}
process.exitCode = failures ? 1 : 0;
