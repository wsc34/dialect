// Builds the runtime stylesheet (WBS 3.1.1): tokens + base layout -> packages/core/dist/runtime/dialect.css,
// with the fonts and their licences copied beside it. Comments and extra whitespace are removed;
// nothing else changes. Checked against the NFR-02 budget by `pnpm check:size`.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const styles = new URL('../packages/core/styles/', import.meta.url);
const out = new URL('../packages/core/dist/runtime/', import.meta.url);
const parts = ['tokens.css', 'base.css'];

const minify = (css) =>
  css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{};,>])\s*/g, '$1')
    .replace(/;}/g, '}')
    .trim();

mkdirSync(out, { recursive: true });
const css = parts.map((p) => minify(readFileSync(new URL(p, styles), 'utf8'))).join('\n');
writeFileSync(new URL('dialect.css', out), `/* Dialect | MIT | fonts: SIL OFL 1.1, see fonts/ */\n${css}\n`);
cpSync(new URL('fonts/', styles), new URL('fonts/', out), { recursive: true });
console.log(`css: ${parts.join(' + ')} -> dist/runtime/dialect.css (${css.length} bytes)`);
