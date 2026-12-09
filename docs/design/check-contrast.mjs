// Checks WCAG 2.x contrast for every colour pairing Dialect components use.
// Usage: node docs/design/check-contrast.mjs  (exit code 1 if any pairing fails)
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../../packages/core/styles/tokens.css', import.meta.url), 'utf8');
const block = (re) => {
  const m = css.match(re);
  return Object.fromEntries(
    [...m[1].matchAll(/--(dl-[\w-]+):\s*(#[0-9a-f]{6})/gi)].map(([, k, v]) => [k, v]),
  );
};
const themes = {
  light: block(/:root,\s*\.dl-theme-light\s*\{([^}]*)\}/),
  dark: block(/\.dl-theme-dark\s*\{([^}]*)\}/),
};
// The blueprint diagram style (D-120) sets every token above on its drawings.
themes.blueprint = { ...themes.light, ...block(/\.dl-style-blueprint :where\([^)]*\)\s*\{([^}]*)\}/) };

const lum = (hex) => {
  const c = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

// [foreground, background, minimum, where it is used]
const pairs = [
  ['dl-ink', 'dl-paper', 4.5, 'body text'],
  ['dl-ink', 'dl-surface', 4.5, 'card text, element labels'],
  ['dl-ink', 'dl-surface-sunk', 4.5, 'container labels, table header'],
  ['dl-ink', 'dl-highlight-soft', 4.5, 'label of a highlighted element'],
  ['dl-ink', 'dl-accent-soft', 4.5, 'hovered tree node'],
  ['dl-ink-muted', 'dl-paper', 4.5, 'captions, secondary text'],
  ['dl-ink-muted', 'dl-surface', 4.5, 'card secondary text'],
  ['dl-ink-muted', 'dl-surface-sunk', 4.5, 'muted text in containers'],
  ['dl-accent', 'dl-paper', 4.5, 'clickable tree node text, links'],
  ['dl-accent', 'dl-surface', 4.5, 'links inside cards'],
  ['dl-accent', 'dl-accent-soft', 4.5, 'hovered clickable node'],
  ['dl-on-accent', 'dl-accent', 4.5, 'primary button text'],
  ['dl-on-token', 'dl-token', 4.5, 'moving token label'],
  ['dl-bus', 'dl-paper', 4.5, 'bus labels (text)'],
  ['dl-bus', 'dl-surface', 3, 'bus rails and taps (graphics)'],
  ['dl-stroke', 'dl-paper', 3, 'element outlines, wires'],
  ['dl-stroke', 'dl-surface', 3, 'element outline against its fill'],
  ['dl-stroke', 'dl-surface-sunk', 3, 'outlines inside containers'],
  ['dl-highlight', 'dl-surface', 3, 'arrival ring (graphic)'],
  ['dl-highlight', 'dl-paper', 3, 'arrival ring on page'],
  ['dl-accent', 'dl-paper', 3, 'focus ring'],
  ['dl-danger', 'dl-surface', 4.5, 'diagnostic text (dev panel)'],
  ['dl-token', 'dl-surface', 3, 'token pill against elements'],
  ['dl-token', 'dl-paper', 3, 'token pill against page'],
];

let failed = 0;
const rows = [];
for (const [theme, t] of Object.entries(themes))
  for (const [fg, bg, min, use] of pairs) {
    const r = ratio(t[fg], t[bg]);
    const ok = r >= min;
    if (!ok) failed++;
    rows.push(
      `| ${theme} | \`--${fg}\` on \`--${bg}\` | ${r.toFixed(2)} | ${min} | ${ok ? 'pass' : '**FAIL**'} | ${use} |`,
    );
  }
console.log(
  '| Theme | Pair | Ratio | Needs | Result | Used for |\n|---|---|---:|---:|---|---|\n' + rows.join('\n'),
);
console.error(failed ? `${failed} pairing(s) fail` : 'all pairings pass');
process.exitCode = failed ? 1 : 0;
