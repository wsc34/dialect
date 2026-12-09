// The NFR-04 measurements on the stress document (WBS 8.1.1): `pnpm perf`, after `pnpm build`.
// Runs e2e/perf/ alone, one worker, in Chromium; figures go to e2e/.out/perf/nfr-04.json.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const cli = createRequire(import.meta.url).resolve('@playwright/test/cli');
const run = spawnSync(
  process.execPath,
  [cli, 'test', '--workers=1', '--reporter=list', ...process.argv.slice(2)],
  {
    stdio: 'inherit',
    env: { ...process.env, DL_PERF: '1' },
  },
);
process.exit(run.status ?? 1);
