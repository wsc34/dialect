// Builds the runtime stylesheet (WBS 3.1.1): tokens + base layout -> packages/core/dist/runtime/dialect.css,
// with the fonts and their licences copied beside it, and dialect-system-fonts.css without them
// (WBS 4.1.1, FR-87). Comments and extra whitespace are removed; nothing else changes. Checked
// against the NFR-02 budget by `pnpm check:size`.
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

// `--system-fonts` (FR-87): the same stylesheet without the four font files. The @font-face
// rules go, and so do the Dialect family names, so each stack starts at its system fallback.
const system = css.replace(/@font-face\{[^}]*\}/g, '').replace(/'Dialect (?:Serif|Sans|Mono)',\s*/g, '');
for (const banned of ['@font-face', 'url(', 'Dialect Serif', 'Dialect Sans', 'Dialect Mono', '.woff2']) {
  if (system.includes(banned)) throw new Error(`dialect-system-fonts.css still contains ${banned}`);
}
writeFileSync(new URL('dialect-system-fonts.css', out), `/* Dialect | MIT | system fonts */\n${system}\n`);

console.log(
  `css: ${parts.join(' + ')} -> dist/runtime/dialect.css (${css.length} bytes), ` +
    `dialect-system-fonts.css (${system.length} bytes)`,
);
