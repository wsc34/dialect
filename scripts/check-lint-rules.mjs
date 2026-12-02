// Proves the project's own ESLint rules fire (WBS 2.1.1 acceptance: "a deliberate rule break fails").
// Each case lints a snippet as if it lived at `path`, and expects `rule` to report it.
import { ESLint } from 'eslint';

const cases = [
  {
    name: 'core imports an adapter by package name',
    path: 'packages/core/src/x.ts',
    code: "import '@dialect-md/markdown-it';",
    rule: 'no-restricted-imports',
  },
  {
    name: 'core imports an adapter by relative path',
    path: 'packages/core/src/x.ts',
    code: "import '../../markdown-it/src/index.js';",
    rule: 'no-restricted-imports',
  },
  {
    name: 'core imports markdown-it directly',
    path: 'packages/core/src/x.ts',
    code: "import 'markdown-it';",
    rule: 'no-restricted-imports',
  },
  { name: 'eval', path: 'packages/core/src/x.ts', code: "eval('1');", rule: 'no-eval' },
  {
    name: 'new Function',
    path: 'packages/core/src/x.ts',
    code: "new Function('return 1');",
    rule: 'no-new-func',
  },
  {
    name: 'innerHTML assignment',
    path: 'packages/core/src/x.ts',
    code: "document.body.innerHTML = 'x';",
    rule: 'no-restricted-syntax',
  },
  {
    name: 'insertAdjacentHTML',
    path: 'packages/core/src/x.ts',
    code: "document.body.insertAdjacentHTML('beforeend', 'x');",
    rule: 'no-restricted-syntax',
  },
  {
    name: 'inline style attribute',
    path: 'packages/core/src/x.ts',
    code: "document.body.setAttribute('style', 'color:red');",
    rule: 'no-restricted-syntax',
  },
];
// Must stay allowed: an adapter may import the core.
const allowed = [
  {
    name: 'adapter imports the core',
    path: 'packages/markdown-it/src/x.ts',
    code: "import '@dialect-md/core';",
  },
];

const eslint = new ESLint();
let failures = 0;
for (const c of cases) {
  const [res] = await eslint.lintText(c.code, { filePath: c.path });
  const hit = res.messages.some((m) => m.ruleId === c.rule);
  if (!hit) failures++;
  console.log(`${hit ? 'ok  ' : 'FAIL'} ${c.name} -> ${c.rule}`);
}
for (const c of allowed) {
  const [res] = await eslint.lintText(c.code, { filePath: c.path });
  const bad = res.messages.filter((m) => m.ruleId === 'no-restricted-imports');
  if (bad.length) failures++;
  console.log(`${bad.length ? 'FAIL' : 'ok  '} ${c.name} (allowed)`);
}
if (failures) {
  console.error(`${failures} lint rule check(s) failed`);
  process.exitCode = 1;
}
