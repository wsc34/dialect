/**
 * CLI options (WBS 7.2.3): `--strict` (FR-16), `--dev` (FR-17) and `--allow-html` (FR-07).
 */
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import MarkdownIt from 'markdown-it';
import { beforeAll, describe, expect, it } from 'vitest';
import { markdownHost } from '../src/host.js';
import { main } from '../src/main.js';
import { sanitize } from '../src/sanitize.js';
import { XSS } from './xss-vectors.js';

let dir: string;
let assets: URL;
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'dialect-options-'));
  const a = join(dir, 'assets');
  mkdirSync(join(a, 'fonts'), { recursive: true });
  writeFileSync(join(a, 'dialect.js'), 'void 0;');
  writeFileSync(join(a, 'dialect.css'), 'p{}');
  writeFileSync(join(a, 'dialect-system-fonts.css'), 'p{}');
  for (const f of [
    'OFL-source-serif-4.txt',
    'OFL-atkinson-hyperlegible-next.txt',
    'OFL-atkinson-hyperlegible-mono.txt',
  ])
    writeFileSync(join(a, 'fonts', f), 'Copyright\n\nLicence\n');
  assets = pathToFileURL(a + '/');
});

function run(...argv: string[]): { code: number; stderr: string } {
  let stderr = '';
  const code = main(argv, {
    stdout: () => undefined,
    stderr: (t) => (stderr += t),
    cwd: dir,
    assets,
    version: '0',
  });
  if (typeof code !== 'number') throw new Error('not a build without --watch');
  return { code, stderr };
}
const write = (name: string, text: string): string => {
  writeFileSync(join(dir, name), text);
  return name;
};
const read = (name: string): string => readFileSync(join(dir, name), 'utf8');

const ERRORS = '```tree\nA\n```\n\n:::page A\nOne.\n:::\n\n:::page A\nTwo.\n:::\n';
const WARNINGS = '# W\n\n:::page <b>Orphan</b> & "co"\nText.\n:::\n';

describe('--strict (FR-16)', () => {
  it('exits 1 when a document has an error, and still writes the page', () => {
    const r = run('build', write('e.md', ERRORS), '--strict');
    expect(r.code).toBe(1);
    expect(r.stderr).toMatch(/error DL0302 /);
    expect(r.stderr).toMatch(/dialect: --strict: failing because of 1 error\n$/);
    expect(read('e.html')).toContain('Two.');
  });
  it('exits 0 with only warnings and info, and 0 for errors without it', () => {
    expect(run('build', write('w.md', WARNINGS), '--strict').code).toBe(0);
    expect(run('build', 'e.md').code).toBe(0);
  });
  it('counts errors across a whole site', () => {
    mkdirSync(join(dir, 's'), { recursive: true });
    writeFileSync(join(dir, 's', 'a.md'), ERRORS);
    writeFileSync(join(dir, 's', 'b.md'), ERRORS);
    const r = run('build', 's', '--site', '-o', 's-out', '--strict');
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('failing because of 2 errors');
  });
});

describe('--dev (FR-17)', () => {
  it('puts every diagnostic in a panel at the top, escaped, open when there are errors', () => {
    run('build', write('d.md', ERRORS), '--dev');
    const page = read('d.html');
    expect(page).toContain(
      '<main class="dl-document">\n<details class="dl-dev" open>\n<summary>Dialect: 1 error, 0 warnings, 0 info</summary>',
    );
    expect(page).toMatch(/<li><code>d\.md:9:9<\/code> error <code>DL0302<\/code>: duplicate page title `A`/);
    expect(page).toContain('<br>Suggestion: rename one of the pages');
  });

  it('escapes author text quoted in messages', () => {
    run('build', write('x.md', WARNINGS), '--dev');
    const panel = /<details class="dl-dev">[\s\S]*?<\/details>/.exec(read('x.html'))?.[0] ?? '';
    expect(panel).toContain('<summary>Dialect: 0 errors, 1 warning, 0 info</summary>');
    expect(panel).toContain('&lt;b&gt;Orphan&lt;/b&gt; &amp; &quot;co&quot;');
    expect(panel).not.toContain('<b>');
  });

  it('says so when there is nothing to report', () => {
    run('build', write('ok.md', '# Fine\n'), '--dev');
    expect(read('ok.html')).toContain(
      '<details class="dl-dev">\n<summary>Dialect: no problems found</summary>\n</details>',
    );
  });

  it('is never in a production build', () => {
    run('build', write('p.md', ERRORS));
    const page = read('p.html');
    expect(page).not.toMatch(/dl-dev|DL0\d{3}|duplicate page title/);
  });

  it('works per page in a site', () => {
    mkdirSync(join(dir, 'ds'), { recursive: true });
    writeFileSync(join(dir, 'ds', 'a.md'), ERRORS);
    writeFileSync(join(dir, 'ds', 'b.md'), '# B\n');
    run('build', 'ds', '--site', '-o', 'ds-out', '--dev');
    expect(read('ds-out/a.html')).toContain('Dialect: 1 error');
    expect(read('ds-out/b.html')).toContain('Dialect: no problems found');
  });
});

/** What must not be left: anything that runs, loads from elsewhere, restyles or imitates Dialect. */
const TAG_OR_NAME =
  /<(?:script|iframe|object|embed|form|button|style|link|meta|base|svg|math|template|noscript|video|audio|source|marquee|body|dl-[a-z]+|x)\b|<input\b(?![^>]*type="checkbox")|\son[a-z]+\s*=|\s(?:style|srcdoc|srcset|formaction|background|id|data-[a-z-]+|target)\s*=|class="dl-/i;
/** A URL attribute that is not http(s), mailto, relative or an image data URL, read as a browser
 * reads it: entities decoded, whitespace and control characters dropped, case ignored. */
const ENTITY: Record<string, string> = { colon: ':', tab: '\t', newline: '\n', amp: '&', sol: '/' };
const decodeAttr = (v: string): string =>
  v.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));?/gi, (m, hex: string, dec: string, name: string) =>
    hex
      ? String.fromCodePoint(parseInt(hex, 16))
      : dec
        ? String.fromCodePoint(Number(dec))
        : (ENTITY[name.toLowerCase()] ?? m),
  );
const BAD_SCHEME = /^(?:javascript|vbscript|file|data:(?!image\/)|\/\/)/;
// eslint-disable-next-line no-control-regex
const IGNORED = /[\u0000-\u0020]/g;
const hasBadUrl = (html: string): boolean =>
  [...html.matchAll(/\s(?:href|src|action|cite|xlink:href)\s*=\s*"([^"]*)"/gi)].some((m) =>
    BAD_SCHEME.test(
      decodeAttr(m[1] ?? '')
        .replace(IGNORED, '')
        .toLowerCase(),
    ),
  );

/** The core's own table markup is expected around a table; only the author's part is checked. */
const authorPart = (html: string): string =>
  html
    .replace(/<div class="dl-table" role="group" tabindex="0" aria-label="[^"]*">/g, '<div>')
    .replace(/ class="dl-align-(?:left|right|center)"/g, '');
/** Attribute values blanked, so text inside a quoted value is not taken for an attribute. */
const blanked = (html: string): string => html.replace(/="[^"]*"/g, '=""');

describe('--allow-html (FR-07, D-112)', () => {
  it(`has at least 50 vectors (${XSS.length})`, () => {
    expect(XSS.length).toBeGreaterThanOrEqual(50);
  });

  it.each(XSS)('leaves nothing executable: %s', (vector) => {
    for (const src of [vector + '\n', `Text ${vector} more text.\n`, `- item\n\n  ${vector}\n`]) {
      const html = authorPart(markdownHost({}, true).render(src));
      expect(blanked(html)).not.toMatch(TAG_OR_NAME);
      expect(hasBadUrl(html)).toBe(false);
      expect(html).not.toMatch(/class="[^"]*\bdl-/);
    }
  });

  it('flags nearly every vector when nothing is sanitised (a control for the checks above)', () => {
    const raw = new MarkdownIt({ html: true });
    const flagged = XSS.filter((v) => {
      const html = raw.render(v + '\n');
      return TAG_OR_NAME.test(blanked(html)) || hasBadUrl(html) || /class="[^"]*\bdl-/.test(html);
    });
    // Only the harmless ones pass: markdown-it does not read `<script/x>` as HTML, and a quoted
    // `onclick=` inside a title is text.
    expect(XSS.filter((v) => !flagged.includes(v))).toEqual([
      '<script/x>alert(1)</script>',
      '<a href="x" title="&quot; onclick=&quot;alert(1)">x</a>',
    ]);
  });

  it('keeps the allowed tags', () => {
    const html = markdownHost({}, true).render(
      'Press <kbd>Ctrl</kbd>+<kbd>C</kbd>; H<sub>2</sub>O; x<sup>2</sup>; <mark>note</mark>; <abbr title="Central processing unit">CPU</abbr>.\n\n<details><summary>More</summary>\n\nHidden *text*.\n\n</details>\n',
    );
    for (const kept of [
      '<kbd>Ctrl</kbd>',
      '<sub>2</sub>',
      '<sup>2</sup>',
      '<mark>note</mark>',
      '<abbr title="Central processing unit">',
      '<details><summary>More</summary>',
      '<em>text</em>',
    ])
      expect(html).toContain(kept);
  });

  it('keeps table alignment as classes and Dialect blocks working around author HTML', () => {
    const html = markdownHost({}, true).render(
      '<div>\n\nIntro <kbd>k</kbd>\n\n</div>\n\n| A | B |\n|:--|--:|\n| 1 | 2 |\n\n```tree\nRoot\n- Topic\n```\n\n:::page Topic\nBody <sup>1</sup>\n:::\n',
    );
    expect(html).toContain('<td class="dl-align-right">2</td>');
    expect(html).not.toContain('style=');
    expect(html).toContain('<dl-tree');
    expect(html).toMatch(/<dl-page id="topic">[\s\S]*Body <sup>1<\/sup>/);
  });

  it('keeps safe links and image data URLs, and only disabled checkboxes', () => {
    const out = sanitize(
      '<a href="https://example.com/x" title="t">a</a> <a href="notes.html#p">b</a> <a href="mailto:a@b.c">c</a> <img src="data:image/png;base64,AA" alt="d"> <input type="checkbox" checked>',
    );
    expect(out).toContain('<a href="https://example.com/x" title="t">a</a>');
    expect(out).toContain('<a href="notes.html#p">b</a>');
    expect(out).toContain('<a href="mailto:a@b.c">c</a>');
    expect(out).toMatch(
      /<img (?:alt="d" src="data:image\/png;base64,AA"|src="data:image\/png;base64,AA" alt="d") \/>/,
    );
    expect(out).toContain('<input type="checkbox" checked disabled />');
  });

  it('is off by default: raw HTML is shown as text (D-016)', () => {
    run('build', write('raw.md', '<kbd>K</kbd> <script>alert(1)</script>\n'));
    expect(read('raw.html')).toContain('&lt;kbd&gt;K&lt;/kbd&gt; &lt;script&gt;');
    run('build', 'raw.md', '-o', 'raw-allowed.html', '--allow-html');
    const allowed = read('raw-allowed.html');
    expect(allowed).toContain('<kbd>K</kbd>');
    expect(allowed).not.toContain('alert(1)</script>');
  });
});

describe('--allow-html cannot wrap Dialect output (M6 audit A6-03)', () => {
  const TREE = '```tree\n- Topic\n```\n';
  const PAGE = ':::page Topic\nInside the card.\n:::\n';
  const DIAGRAM = '```diagram\nbox A\nbox B\nwire A -> B\n```\n';
  /** Every tag named `tag` opened before `at` in `html` is closed before it. */
  const closedBefore = (html: string, tag: string, at: string): boolean => {
    const head = html.slice(0, html.indexOf(at));
    const open = head.match(new RegExp(`<${tag}[\\s>]`, 'gi'))?.length ?? 0;
    const close = head.match(new RegExp(`</${tag}>`, 'gi'))?.length ?? 0;
    return html.includes(at) && open === close;
  };

  it.each([
    ['a', '<a href="https://example.com/phish">'],
    ['details', '<details><summary>More</summary>'],
    ['table', '<table><tr><td>'],
  ])('an unclosed <%s> ends before the next block', (tag, opener) => {
    const html = markdownHost({}, true).render(`${opener}\n\n${TREE}\n${PAGE}\n${DIAGRAM}`);
    expect(closedBefore(html, tag, '<dl-tree')).toBe(true);
    expect(closedBefore(html, tag, '<dl-diagram')).toBe(true);
    expect(html).toContain('Inside the card.');
  });

  it.each([
    [
      'handlers, style and an id',
      '<p onclick="alert(1)" style="position:fixed;inset:0" id="topic-title">dlblockmarker0</p>',
    ],
    ['spaces inside', '<p> dlblockmarker1 </p>'],
    ['upper case', '<P>DLBLOCKMARKER2</P>'],
    ['the q spelling', '<p onmouseover="alert(1)">dlblockmarkerqq3</p>'],
    ['entities', '<p onclick="alert(1)">dlblockmark&#101;r4</p>'],
  ])('author HTML shaped like a placeholder is sanitised: %s (M7 audit A7-01)', (_, shaped) => {
    const html = markdownHost({}, true).render(`${shaped}

${TREE}
${PAGE}
${shaped}
`);
    expect(html).not.toMatch(/\son\w+=|\sstyle=|id="topic-title"[^>]*>dlblock/i);
    // The real blocks still land in place.
    expect(html).toContain('<dl-tree');
    expect(html).toContain('Inside the card.');
  });

  it('a stray closing tag after a block does not close Dialect markup', () => {
    const html = markdownHost({}, true).render(`${TREE}\n</dl-tree></div></section>\n\nAfter.\n`);
    expect(html.match(/<\/dl-tree>/g)?.length).toBe(1);
  });
});

describe('--diagram-style (D-120)', () => {
  it('draws every document in the style it names', () => {
    expect(run('build', write('ds.md', '# Notes\n'), '--diagram-style', 'blueprint').code).toBe(0);
    expect(read('ds.html')).toContain('<main class="dl-document">\n<div class="dl-style-blueprint">');
  });

  it("lets a document's own diagram-style win", () => {
    write('own.md', '---\ndiagram-style: classic\n---\n\n# Notes\n');
    run('build', 'own.md', '--diagram-style', 'blueprint');
    expect(read('own.html')).not.toContain('dl-style-');
  });

  it('adds nothing for classic', () => {
    run('build', write('cl.md', '# Notes\n'), '--diagram-style', 'classic');
    expect(read('cl.html')).not.toContain('dl-style-');
  });

  it('refuses an unknown style with a usage error', () => {
    const r = run('build', write('bad.md', '# Notes\n'), '--diagram-style', 'neon');
    expect(r.code).toBe(2);
    expect(r.stderr).toMatch(/^dialect: --diagram-style takes classic or blueprint \(got "neon"\)/);
  });
});
