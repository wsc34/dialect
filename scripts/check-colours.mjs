// FR-90: no hard-coded colours outside the token file (`pnpm lint:colours`, part of `pnpm check`).
//
// Scans every CSS file and the TypeScript source of every package. Colour values are allowed only
// in packages/core/styles/tokens.css. Before scanning, it proves itself on deliberate breaks, so a
// broken checker cannot pass silently.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const TOKEN_FILE = 'packages/core/styles/tokens.css';
const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'coverage',
  'playwright-report',
  'test-results',
  '.out',
]); // .out: e2e build output (e2e/.out/)
// Mock-up page chrome is a frozen Gate 3 artefact, not Dialect output.
const SKIP_PATHS = ['docs/design/mockups/'];

// CSS named colours (CSS Color 4), except the keywords that carry no colour of their own.
const NAMED = new Set(
  (
    'aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown ' +
    'burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan ' +
    'darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid ' +
    'darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet ' +
    'deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ' +
    'ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki ' +
    'lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow ' +
    'lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray ' +
    'lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine ' +
    'mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise ' +
    'mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab ' +
    'orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru ' +
    'pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown ' +
    'seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan ' +
    'teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen'
  ).split(' '),
);
const FUNCTIONS = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\s*\(/i;
const HEX = /#[0-9a-fA-F]{3,8}\b/;
const QUOTED_HEX = /['"`]#[0-9a-fA-F]{3,8}['"`]/;

/** Problems in one file's text, as `line: message`. */
export function findColours(text, kind) {
  const problems = [];
  const lines = text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')).split('\n');
  lines.forEach((line, i) => {
    if (kind === 'css') {
      // Only declaration values: `property: value`, not selectors such as `#id` or `a:hover`.
      for (const m of line.matchAll(/(?:^|[;{])\s*(--?[\w-]+|[a-z-]+)\s*:\s*([^;{}]*)/gi)) {
        const value = (m[2] ?? '').replace(/url\([^)]*\)|'[^']*'|"[^"]*"/g, '');
        const word = value
          .toLowerCase()
          .match(/[a-z]+/g)
          ?.find((w) => NAMED.has(w));
        if (HEX.test(value) || FUNCTIONS.test(value) || word) {
          problems.push(`${i + 1}: colour value in \`${m[1]}: ${(m[2] ?? '').trim()}\``);
        }
      }
    } else if (FUNCTIONS.test(line) || QUOTED_HEX.test(line)) {
      problems.push(`${i + 1}: colour value in \`${line.trim()}\``);
    }
  });
  return problems;
}

function files(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    const rel = relative(root, path).replace(/\\/g, '/');
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name) && !SKIP_PATHS.some((p) => `${rel}/`.startsWith(p))) files(path, out);
    } else if (rel !== TOKEN_FILE && !SKIP_PATHS.some((p) => rel.startsWith(p))) {
      if (rel.endsWith('.css')) out.push([rel, 'css']);
      else if (/^packages\/[^/]+\/src\/.*\.ts$/.test(rel)) out.push([rel, 'ts']);
    }
  }
  return out;
}

// Self-test: each deliberate break must be found, and clean code must pass.
const proofs = [
  ['.a { color: #fff; }', 'css', 1],
  ['.a { background: rgb(0 0 0 / 0.5); }', 'css', 1],
  ['.a { border: 1px solid red; }', 'css', 1],
  ['.a { fill: oklch(0.5 0.1 200); }', 'css', 1],
  ["el.style.setProperty('color', '#c00');", 'ts', 1],
  ["el.style.color = 'rgb(1, 2, 3)';", 'ts', 1],
  ['#main .a:hover { color: var(--dl-ink); border-color: transparent; font-family: "Red Hat"; }', 'css', 0],
  ['const href = `#${slug}`;', 'ts', 0],
];
let failed = 0;
for (const [code, kind, expected] of proofs) {
  const found = findColours(code, kind).length;
  if (found !== expected) {
    failed++;
    console.error(`self-test FAIL: expected ${expected} problem(s) in ${kind} \`${code}\`, found ${found}`);
  }
}

const all = files(root);
for (const [rel, kind] of all) {
  for (const problem of findColours(readFileSync(join(root, rel), 'utf8'), kind)) {
    failed++;
    console.error(`${rel}:${problem} (use a --dl-* token; colours live only in ${TOKEN_FILE})`);
  }
}
if (failed === 0) console.log(`colours: ${all.length} files clean; ${proofs.length} self-test cases pass`);
process.exitCode = failed ? 1 : 0;
