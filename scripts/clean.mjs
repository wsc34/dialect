// Empties every package's dist/ before a build, so files of deleted or moved modules are never
// published (WBS 8.3.2: tsc writes but never removes).
import { rmSync } from 'node:fs';

for (const p of ['core', 'markdown-it', 'remark', 'cli'])
  rmSync(`packages/${p}/dist`, { recursive: true, force: true });
