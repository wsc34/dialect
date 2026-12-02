// Bundle and font size budgets (NFR-02). Fails if any existing artefact group exceeds its budget.
import { existsSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const { budgets } = JSON.parse(readFileSync(new URL('./size-budgets.json', import.meta.url), 'utf8'));
const kb = (n) => (n / 1024).toFixed(1) + ' KB';
let failures = 0;
for (const b of budgets) {
  const present = b.files.filter((f) => existsSync(f));
  if (present.length === 0) {
    console.log(`pending  ${b.name}: not built yet (${b.pendingUntil ?? 'later'})`);
    continue;
  }
  if (present.length < b.files.length) {
    failures++;
    console.error(`FAIL     ${b.name}: missing ${b.files.filter((f) => !existsSync(f)).join(', ')}`);
    continue;
  }
  const size = present.reduce((n, f) => {
    const buf = readFileSync(f);
    return n + (b.gzip ? gzipSync(buf, { level: 9 }).length : buf.length);
  }, 0);
  const ok = size <= b.limit;
  if (!ok) failures++;
  console.log(
    `${ok ? 'ok      ' : 'FAIL    '} ${b.name}: ${kb(size)} of ${kb(b.limit)}${b.gzip ? ' gzipped' : ''}`,
  );
}
process.exitCode = failures ? 1 : 0;
