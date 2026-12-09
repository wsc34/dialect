/**
 * The `dialect build` command, single-file mode (WBS 7.2.1; FR-16, FR-84, FR-87; A1-20).
 *
 * Runs `main` in-process against stand-in runtime assets, so it needs no build. The browser
 * check of a real build from `file://` is e2e/cli-single-file.spec.ts.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { main, USAGE, type Io } from '../src/main.js';
import { markdownHost } from '../src/host.js';
import { outputClash, rewriteLinks } from '../src/site.js';

vi.mock('../src/host.js', async (load) => {
  const real = await load<typeof import('../src/host.js')>();
  return {
    markdownHost: (options: Parameters<typeof real.markdownHost>[0]) => {
      const md = real.markdownHost(options);
      const render = md.render.bind(md);
      md.render = (src: string, env?: object) => {
        if (src.includes('ENGINE-FAIL')) throw new Error('engine\nbroke\u0007');
        return render(src, env as never);
      };
      return md;
    },
  };
});

const fixtures = new URL('../../../demo/fixtures/', import.meta.url);
const OFL = (name: string): string =>
  `Copyright 2020 The ${name} Project Authors\n\nThis Font Software is licensed under the SIL Open Font License, Version 1.1.\nLICENCE BODY\n`;

let dir: string;
let assets: URL;
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'dialect-cli-'));
  const a = join(dir, 'assets');
  mkdirSync(join(a, 'fonts'), { recursive: true });
  writeFileSync(join(a, 'dialect.js'), '/* Dialect | MIT */\nconsole.log("runtime");');
  writeFileSync(
    join(a, 'dialect.css'),
    "/* Dialect | MIT | fonts: SIL OFL 1.1, see fonts/ */\n@font-face{font-family:'Dialect Serif';src:url('fonts/serif.woff2') format('woff2')}p{color:red}",
  );
  writeFileSync(join(a, 'dialect-system-fonts.css'), '/* Dialect | MIT | system fonts */\np{color:red}');
  writeFileSync(join(a, 'fonts', 'serif.woff2'), Buffer.from([1, 2, 3, 4]));
  writeFileSync(join(a, 'fonts', 'OFL-source-serif-4.txt'), OFL('Source Serif 4'));
  writeFileSync(join(a, 'fonts', 'OFL-atkinson-hyperlegible-next.txt'), OFL('Atkinson Next'));
  writeFileSync(join(a, 'fonts', 'OFL-atkinson-hyperlegible-mono.txt'), OFL('Atkinson Mono'));
  assets = pathToFileURL(a + '/');
  writeFileSync(join(dir, 'aqa.md'), readFileSync(new URL('aqa-7517.md', fixtures)));
});

interface Run {
  code: number;
  stdout: string;
  stderr: string;
}
function run(...argv: string[]): Run {
  let stdout = '';
  let stderr = '';
  const io: Io = {
    stdout: (t) => (stdout += t),
    stderr: (t) => (stderr += t),
    cwd: dir,
    assets,
    version: '9.9.9',
  };
  const code = main(argv, io);
  if (typeof code !== 'number') throw new Error('not a build without --watch');
  return { code, stdout, stderr };
}
const write = (name: string, text: string): string => {
  writeFileSync(join(dir, name), text);
  return name;
};
const read = (name: string): string => readFileSync(join(dir, name), 'utf8');
const sha = (text: string): string => createHash('sha256').update(text, 'utf8').digest('base64');

describe('dialect build file.md (FR-84)', () => {
  it('writes one page beside the input and reports diagnostics on stderr (FR-16)', () => {
    const r = run('build', 'aqa.md');
    expect(r.code).toBe(0);
    expect(r.stdout).toBe('');
    expect(r.stderr).toMatch(/^aqa\.md:47:1 info DL0606 .+\n {2}suggestion: .+\n/);
    expect(r.stderr).toContain('dialect: built aqa.html (0 errors, 0 warnings, 1 info)');
    const page = read('aqa.html');
    expect(page).toMatch(/^<!doctype html>\n<html lang="en">/);
    expect(page).toContain('<title>AQA 7517 reference sample</title>');
    expect(page).toContain('<main class="dl-document">');
    // The body is exactly what the markdown-it plugin renders (FR-81).
    const body = markdownHost({ file: 'aqa.md' }).render(read('aqa.md'));
    expect(page).toContain(body);
  });

  it('allows exactly its inline script and style, by hash, and nothing from elsewhere (D-041)', () => {
    run('build', 'aqa.md');
    const page = read('aqa.html');
    const script = /<script>([\s\S]*?)<\/script>/.exec(page)?.[1] ?? '';
    const style = /<style>([\s\S]*?)<\/style>/.exec(page)?.[1] ?? '';
    const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(page)?.[1] ?? '';
    expect(script).toContain('console.log("runtime")');
    expect(csp.split('; ')).toEqual([
      "default-src 'none'",
      `script-src 'sha256-${sha(script)}'`,
      `style-src 'sha256-${sha(style)}'`,
      'font-src data:',
      "img-src 'self' data: https:",
      "base-uri 'none'",
      "form-action 'none'",
    ]);
    expect(page.match(/<script\b/g)).toHaveLength(1);
    expect(page.match(/<style\b/g)).toHaveLength(1);
    expect(page).not.toMatch(/\sstyle="|\son[a-z]+=|<link\b|src="(?!data:)/);
  });

  it('inlines the fonts with their licence, or leaves them out with --system-fonts (FR-87)', () => {
    run('build', 'aqa.md');
    const withFonts = read('aqa.html');
    expect(withFonts).toContain(
      `url(data:font/woff2;base64,${Buffer.from([1, 2, 3, 4]).toString('base64')})`,
    );
    expect(withFonts).not.toContain("url('fonts/");
    expect(withFonts).toContain('Copyright 2020 The Source Serif 4 Project Authors');
    expect(withFonts).toContain('Copyright 2020 The Atkinson Mono Project Authors');
    expect(withFonts.match(/LICENCE BODY/g)).toHaveLength(1);
    expect(withFonts).toContain('see above */');

    expect(run('build', 'aqa.md', '-o', 'plain.html', '--system-fonts').code).toBe(0);
    const system = read('plain.html');
    expect(system).not.toMatch(/@font-face|woff2|Copyright/);
    expect(system.length).toBeLessThan(withFonts.length);
  });

  it('writes to -o, creating folders, or to stdout with -o -', () => {
    expect(run('build', 'aqa.md', '-o', 'out/deep/page.html').code).toBe(0);
    expect(read('out/deep/page.html')).toContain('<title>AQA 7517');
    const r = run('build', 'aqa.md', '--out', '-');
    expect(r.code).toBe(0);
    expect(r.stdout).toMatch(/^<!doctype html>[\s\S]*<\/html>\n$/);
    expect(r.stderr).toContain('dialect: built stdout');
  });

  it('titles the page from its first heading, as plain text, or else the file name', () => {
    run('build', write('t1.md', '# A <b>bold</b> & *neat* `title`\n'));
    expect(read('t1.html')).toContain('<title>A &lt;b&gt;bold&lt;/b&gt; &amp; neat title</title>');
    run('build', write('no heading.md', 'Just text.\n'));
    expect(read('no heading.html')).toContain('<title>no heading</title>');
    run('build', write('a&b.md', 'Text.\n'));
    expect(read('a&b.html')).toContain('<title>a&amp;b</title>');
  });

  it('builds when the document has errors, exiting 0 without --strict (FR-16, FR-18)', () => {
    const src = write('dup.md', '```tree\nA\n```\n\n:::page A\nOne.\n:::\n\n:::page A\nTwo.\n:::\n');
    const r = run('build', src);
    expect(r.code).toBe(0);
    expect(r.stderr).toMatch(/^dup\.md:9:9 error DL0302 duplicate page title "A"/m);
    expect(r.stderr).toContain('(1 errors, 0 warnings, 0 info)');
    expect(read('dup.html')).toContain('Two.');
    expect(read('dup.html')).not.toContain('DL0'); // no diagnostics in a production page (FR-17)
  });

  it('accepts a byte-order mark', () => {
    run('build', write('bom.md', '﻿# Marked\n'));
    expect(read('bom.html')).toContain('<h1>Marked</h1>');
  });
});

describe('the Markdown host (FR-01, D-110)', () => {
  const render = (src: string): string => markdownHost().render(src);
  it('renders GFM task lists and autolinks, and escapes raw HTML (D-016)', () => {
    const html = render(
      '- [x] done\n- [ ] to do\n- [y] not a box\n\nSee https://example.com.\n\n<script>x</script>\n',
    );
    expect(html).toContain('<li class="task-list-item"><input type="checkbox" checked disabled> done</li>');
    expect(html).toContain('<li class="task-list-item"><input type="checkbox" disabled> to do</li>');
    expect(html).toContain('<li>[y] not a box</li>');
    expect(html).toContain('<a href="https://example.com">https://example.com</a>');
    expect(html).toContain('&lt;script&gt;');
  });
  it('makes no checkbox from an escaped or later bracket', () => {
    expect(render('- \\[x] escaped\n- text [x] later\n')).not.toContain('<input');
  });
  it('links www. addresses as GFM does, but not bare domains or file names (A6-04)', () => {
    expect(render('See www.example.com now.')).toContain(
      '<a href="http://www.example.com">www.example.com</a>',
    );
    expect(render('Visit WWW.Example.org/path?x=1.')).toContain('>WWW.Example.org/path?x=1</a>');
    expect(render('Mail me@example.com.')).toContain('<a href="mailto:me@example.com">');
    for (const plain of ['See example.com now.', 'File notes.md and a.b.', 'Version 1.2.3.'])
      expect(render(plain)).not.toContain('<a ');
  });
});

describe('failures exit 2 with a clear message (FR-16, A1-20)', () => {
  it.each([
    [['build', 'missing.md'], 'dialect: error: cannot read missing.md: no such file or directory'],
    [['build', 'aqa.md', '-o', 'aqa.md'], 'dialect: error: the output would overwrite the input: aqa.md'],
  ])('%j', (argv, text) => {
    const r = run(...argv);
    expect(r.code).toBe(2);
    expect(r.stderr).toBe(text + '\n');
  });

  it('reports an error thrown by the Markdown engine on one line (A1-20)', () => {
    const r = run('build', write('boom.md', 'ENGINE-FAIL\n'));
    expect(r.code).toBe(2);
    expect(r.stderr).toBe('dialect: error: the Markdown engine failed on boom.md: engine broke\n');
  });

  it('reports a missing runtime build', () => {
    let stderr = '';
    const code = main(['build', 'aqa.md', '-o', 'x.html'], {
      stdout: () => undefined,
      stderr: (t) => (stderr += t),
      cwd: dir,
      assets: pathToFileURL(join(dir, 'nowhere') + '/'),
      version: '0',
    });
    expect(code).toBe(2);
    expect(stderr).toMatch(/dialect: error: cannot load the runtime files: /);
  });

  it.each([
    [[], 'no command'],
    [['make', 'a.md'], 'unknown command "make"'],
    [['build'], 'no input file'],
    [['build', 'a.md', 'b.md'], 'one input at a time (got 2)'],
    [['build', 'a.md', '--nope'], "Unknown option '--nope'"],
    [['build', '.'], '. is a folder; add --site -o <folder> to build a site'],
    [['build', 'aqa.md', '--site', '-o', 'x'], '--site builds a folder; aqa.md is a file'],
    [['build', '.', '--site'], '--site needs an output folder: -o <folder>'],
    [['build', '.', '--site', '-o', '-'], '--site needs an output folder: -o <folder>'],
  ])('usage error for %j', (argv, text) => {
    const r = run(...argv);
    expect(r.code).toBe(2);
    expect(r.stderr).toContain(text);
    expect(r.stderr).toContain(USAGE);
  });

  it('prints help and version on stdout', () => {
    expect(run('--help')).toEqual({ code: 0, stdout: USAGE, stderr: '' });
    expect(run('-v')).toEqual({ code: 0, stdout: 'dialect 9.9.9\n', stderr: '' });
  });
});

describe('dialect build <folder> --site (FR-85)', () => {
  const site = (...files: [string, string | Buffer][]): string => {
    const root = mkdtempSync(join(dir, 'site-'));
    for (const [name, text] of files) {
      mkdirSync(join(root, name, '..'), { recursive: true });
      writeFileSync(join(root, name), text);
    }
    return root;
  };
  const sample = (): string =>
    site(
      [
        'index.md',
        '# Home\n\n[A](notes.md) [B](topics/cpu.md#card) [C](gone.md) [D](https://x.org/a.md) [E](#top) [F](my%20notes.md?x=1) ![logo](img/logo.png)\n',
      ],
      ['notes.md', '# Notes\n\n[home](./index.md)\n'],
      ['my notes.md', 'Spaced.\n'],
      ['topics/cpu.md', '# CPU\n\n[up](../index.md) [notes](../NOTES.md)\n\n:::page Orphan\nText.\n:::\n'],
      ['img/logo.png', Buffer.from([137, 80, 78, 71])],
      ['.hidden/secret.md', '# Hidden\n'],
      ['node_modules/pkg/readme.md', '# Dependency\n'],
      ['notes.txt', 'not copied'],
    );

  it('copies SVG images only after cleaning them (M7 audit A7-03)', () => {
    const NS = 'xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"';
    const root = site(
      ['index.md', '# Pictures\n\n![a](a.svg) ![b](b.svg) ![c](c.svg)\n'],
      [
        'a.svg',
        `<?xml version="1.0"?>\n<svg ${NS} viewBox="0 0 10 10"><script>alert(document.domain)</script>` +
          '<a href="javascript:alert(2)"><rect width="10" height="10" onclick="alert(3)" fill="url(#g)"/></a>' +
          '<linearGradient id="g" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="red"/></linearGradient>' +
          '<foreignObject><body xmlns="http://www.w3.org/1999/xhtml"><iframe src="javascript:alert(4)"/></body></foreignObject>' +
          '<animate attributeName="href" to="javascript:alert(5)"/><set attributeName="onload" to="alert(6)"/>' +
          '<use xlink:href="https://evil.example/x.svg#a"/><use href="#g"/>' +
          '<style>@import url(https://evil.example/x.css); rect { fill: url(https://evil.example/p) }</style>' +
          '<circle r="1" style="fill:url(https://evil.example/q)"/>' +
          '<style>rect { fill: u\\72l(https://evil.example/e) }</style><ellipse rx="1" fill="u&#114;l(https://evil.example/f)"/></svg>',
      ],
      [
        'b.svg',
        `<svg ${NS} viewBox="0 0 4 4"><path d="M0 0L4 4" stroke="black"/><text x="1" y="3">Hi &amp; bye</text></svg>`,
      ],
      ['c.svg', '<html><script>alert(7)</script></html>'],
    );
    const out = join(root, '..', 'svg-' + root.slice(-6));
    const r = run('build', root, '--site', '-o', out);
    expect(r.code).toBe(0);
    const a = readFileSync(join(out, 'a.svg'), 'utf8');
    for (const bad of [
      '<script',
      'alert',
      'javascript:',
      'onclick',
      '<animate',
      '<set',
      'foreignObject',
      'evil.example',
      '@import',
      '<a ',
    ])
      expect(a, bad).not.toContain(bad);
    // The drawing itself survives, with SVG's mixed-case names.
    for (const kept of [
      'viewBox="0 0 10 10"',
      '<linearGradient id="g" gradientUnits="userSpaceOnUse">',
      'fill="url(#g)"',
      '<rect width="10" height="10"',
      '<use href="#g"',
    ])
      expect(a, kept).toContain(kept);
    // A harmless file comes through with its drawing and text intact.
    const b = readFileSync(join(out, 'b.svg'), 'utf8');
    expect(b).toContain('<path d="M0 0L4 4" stroke="black"');
    expect(b).toContain('Hi &amp; bye');
    // Not an SVG at all: left out.
    expect(() => readFileSync(join(out, 'c.svg'))).toThrow();
    expect(r.stderr).toContain(
      'dialect: warning: a.svg: scripts, event handlers, links or animation removed',
    );
    expect(r.stderr).toContain('dialect: warning: c.svg: not copied: nothing safe to keep in this SVG');
    expect(r.stderr).not.toContain('b.svg');
  });

  it('writes one page per .md file and the shared runtime once', () => {
    const root = sample();
    const r = run('build', root, '--site', '-o', join(root, '..', 'out-' + root.slice(-6)));
    expect(r.code).toBe(0);
    const out = join(root, '..', 'out-' + root.slice(-6));
    const has = (p: string): boolean => {
      try {
        readFileSync(join(out, p));
        return true;
      } catch {
        return false;
      }
    };
    for (const p of ['index.html', 'notes.html', 'my notes.html', 'topics/cpu.html', 'img/logo.png'])
      expect(has(p), p).toBe(true);
    for (const p of [
      '_dialect/dialect.js',
      '_dialect/dialect.css',
      '_dialect/fonts/serif.woff2',
      '_dialect/fonts/OFL-source-serif-4.txt',
    ])
      expect(has(p), p).toBe(true);
    for (const p of ['.hidden/secret.html', 'node_modules/pkg/readme.html', 'notes.txt'])
      expect(has(p), p).toBe(false);
    expect(r.stderr).toMatch(/dialect: built 4 pages in .+ \(0 errors, 1 warnings, 0 info\)\n$/);
    // Diagnostics name the file by its path, with forward or back slashes as the system writes them.
    expect(r.stderr).toMatch(/topics[\\/]cpu\.md:5:9 warning DL0303 /);
  });

  it('links each page to the shared files by relative URL, under script-src self (D-041)', () => {
    const root = sample();
    const out = join(root, 'out');
    run('build', root, '--site', '-o', out);
    const top = readFileSync(join(out, 'index.html'), 'utf8');
    const deep = readFileSync(join(out, 'topics', 'cpu.html'), 'utf8');
    expect(top).toContain(
      '<link rel="stylesheet" href="_dialect/dialect.css">\n<script src="_dialect/dialect.js" defer></script>',
    );
    expect(deep).toContain('<link rel="stylesheet" href="../_dialect/dialect.css">');
    expect(deep).toContain('<script src="../_dialect/dialect.js" defer></script>');
    for (const page of [top, deep]) {
      expect(page).toContain(
        `content="default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data: https:; base-uri 'none'; form-action 'none'"`,
      );
      expect(page).not.toMatch(/<style|<script>|\sstyle="|\son[a-z]+=/);
    }
    expect(top).toContain('<title>Home</title>');
    expect(readFileSync(join(out, 'my notes.html'), 'utf8')).toContain('<title>my notes</title>');
  });

  it('rewrites relative links between the Markdown files, and nothing else', () => {
    const root = sample();
    const out = join(root, 'out');
    run('build', root, '--site', '-o', out);
    const top = readFileSync(join(out, 'index.html'), 'utf8');
    expect(top).toContain('href="notes.html"');
    expect(top).toContain('href="topics/cpu.html#card"');
    expect(top).toContain('href="my%20notes.html?x=1"');
    expect(top).toContain('href="gone.md"'); // no such file: left alone
    expect(top).toContain('href="https://x.org/a.md"');
    expect(top).toContain('href="#top"');
    expect(top).toContain('src="img/logo.png"');
    const deep = readFileSync(join(out, 'topics', 'cpu.html'), 'utf8');
    expect(deep).toContain('href="../index.html"');
    expect(deep).toContain('href="../NOTES.md"'); // file names are matched exactly
  });

  it('skips its own output folder inside the input, so it can be rebuilt', () => {
    const root = sample();
    const out = join(root, 'out');
    expect(run('build', root, '--site', '-o', out).code).toBe(0);
    const again = run('build', root, '--site', '-o', out);
    expect(again.code).toBe(0);
    expect(again.stderr).toMatch(/built 4 pages/);
  });

  it('uses the system-fonts stylesheet, and no font files, with --system-fonts (FR-87)', () => {
    const root = sample();
    const out = join(root, 'out');
    run('build', root, '--site', '-o', out, '--system-fonts');
    expect(readFileSync(join(out, '_dialect', 'dialect.css'), 'utf8')).toContain('system fonts');
    expect(() => readFileSync(join(out, '_dialect', 'fonts', 'serif.woff2'))).toThrow();
  });

  it.each([
    [() => site(['a.txt', 'x']), /dialect: error: no \.md files in /],
    [
      () => site(['_dialect/a.md', '# A\n']),
      /dialect: error: _dialect\/a\.md: the _dialect folder is kept for the runtime files/,
    ],
  ])('fails clearly: %#', (make, text) => {
    const root = make();
    const r = run('build', root, '--site', '-o', join(root, 'out'));
    expect(r.code).toBe(2);
    expect(r.stderr).toMatch(text);
  });

  it('refuses to write the site over its own input', () => {
    const root = sample();
    const r = run('build', root, '--site', '-o', root);
    expect(r.code).toBe(2);
    expect(r.stderr).toMatch(/the output folder would be the input folder/);
  });
});

describe('site mode stays inside its input (M6 audit A6-01, A6-02, A6-05)', () => {
  const make = (): { root: string; outside: string; out: string } => {
    const base = mkdtempSync(join(dir, 'links-'));
    const root = join(base, 'in');
    const outside = join(base, 'private');
    mkdirSync(root);
    mkdirSync(outside);
    writeFileSync(join(root, 'index.md'), '# Home\n');
    writeFileSync(join(outside, 'secret.md'), '# Secret\n');
    writeFileSync(join(outside, 'secret.png'), Buffer.from([137, 80, 78, 71]));
    return { root, outside, out: join(base, 'out') };
  };
  const exists = (p: string): boolean => {
    try {
      readFileSync(p);
      return true;
    } catch {
      return false;
    }
  };
  /** A file symlink needs a privilege on Windows; a junction does not. */
  const fileLink = (target: string, path: string): boolean => {
    try {
      symlinkSync(target, path, 'file');
      return true;
    } catch {
      return false;
    }
  };

  it('does not follow a linked folder (a junction on Windows) out of the input', () => {
    const { root, outside, out } = make();
    symlinkSync(outside, join(root, 'linkdir'), 'junction');
    expect(run('build', root, '--site', '-o', out).code).toBe(0);
    expect(exists(join(out, 'index.html'))).toBe(true);
    expect(exists(join(out, 'linkdir', 'secret.html'))).toBe(false);
    expect(exists(join(out, 'linkdir', 'secret.png'))).toBe(false);
  });

  it('does not build or copy a linked file', () => {
    const { root, outside, out } = make();
    const md = fileLink(join(outside, 'secret.md'), join(root, 'secret.md'));
    const png = fileLink(join(outside, 'secret.png'), join(root, 'secret.png'));
    if (!md || !png) return; // no symlink privilege here: CI on Linux runs it
    expect(run('build', root, '--site', '-o', out).code).toBe(0);
    expect(exists(join(out, 'secret.html'))).toBe(false);
    expect(exists(join(out, 'secret.png'))).toBe(false);
  });

  it('refuses an output that is the input under another spelling', () => {
    write('case.md', '# Case\n');
    const before = read('case.md');
    const caseless = exists(join(dir, 'CASE.MD'));
    const r = run('build', 'case.md', '-o', 'CASE.MD');
    if (caseless) {
      expect(r.code).toBe(2);
      expect(r.stderr).toBe('dialect: error: the output would overwrite the input: case.md\n');
    }
    expect(read('case.md')).toBe(before);
  });

  it('names files in the --dev panel the same on every machine', () => {
    const { root, out } = make();
    mkdirSync(join(root, 'sub'));
    writeFileSync(join(root, 'sub', 'p.md'), ':::page Orphan\nText.\n:::\n');
    run('build', root, '--site', '-o', out, '--dev');
    expect(readFileSync(join(out, 'sub', 'p.html'), 'utf8')).toMatch(/<li><code>sub\/p\.md:1:9<\/code>/);
    run('build', join(root, 'sub', 'p.md'), '-o', join(out, 'single.html'), '--dev');
    expect(readFileSync(join(out, 'single.html'), 'utf8')).toMatch(/<li><code>p\.md:1:9<\/code>/);
  });
});

describe('site mode details (M6 audit A6-11)', () => {
  const folder = (files: Record<string, string>): string => {
    const root = mkdtempSync(join(dir, 'a611-'));
    for (const [name, text] of Object.entries(files)) {
      mkdirSync(join(root, name, '..'), { recursive: true });
      writeFileSync(join(root, name), text);
    }
    return root;
  };

  it('(a) refuses two inputs that would be written to one page, whatever the letter case', () => {
    expect(outputClash({ pages: ['a.md', 'a.MD'], images: [] })).toBe(
      'a.md and a.MD would both be written to a.html (letter case is ignored on many systems); rename one',
    );
    expect(outputClash({ pages: ['A.md', 'a.md'], images: [] })).toMatch(/^A\.md and a\.md would both/);
    expect(outputClash({ pages: ['x.md'], images: ['img/a.png', 'IMG/A.PNG'] })).toMatch(
      /^img\/a\.png and IMG/,
    );
    expect(outputClash({ pages: ['_Dialect/x.md'], images: [] })).toBe(
      '_Dialect/x.md: the _dialect folder is kept for the runtime files',
    );
    expect(outputClash({ pages: ['a.md', 'b.md', 'sub/a.md'], images: ['a.png'] })).toBeUndefined();
    // And the CLI stops with it, before writing anything.
    const root = folder({ 'index.md': '# Home\n', '_DIALECT/x.md': '# X\n' });
    const r = run('build', root, '--site', '-o', join(root, '..', `${root.slice(-6)}-out`));
    expect(r.code).toBe(2);
    expect(r.stderr).toBe(
      'dialect: error: _DIALECT/x.md: the _dialect folder is kept for the runtime files\n',
    );
  });

  it('(b) leaves a link with an encoded slash alone: a server reads it as one file name', () => {
    const pages = new Set(['index.md', 'sub/b.md']);
    expect(rewriteLinks('<a href="sub%2Fb.md">x</a>', 'index.md', pages)).toBe('<a href="sub%2Fb.md">x</a>');
    expect(rewriteLinks('<a href="sub%5cb.md">x</a>', 'index.md', pages)).toBe('<a href="sub%5cb.md">x</a>');
    expect(rewriteLinks('<a href="sub/b.md">x</a>', 'index.md', pages)).toBe('<a href="sub/b.html">x</a>');
  });

  it('(c) warns about a link that matches a page only if letter case is ignored, and leaves it', () => {
    const told: [string, string][] = [];
    const html = rewriteLinks(
      '<a href="SUB/B.MD#x">x</a>',
      'index.md',
      new Set(['index.md', 'sub/b.md']),
      (h, p) => told.push([h, p]),
    );
    expect(html).toBe('<a href="SUB/B.MD#x">x</a>');
    expect(told).toEqual([['SUB/B.MD#x', 'sub/b.md']]);
    const root = folder({ 'index.md': '[b](SUB/B.MD)\n', 'sub/b.md': '# B\n' });
    const r = run('build', root, '--site', '-o', join(root, '..', `${root.slice(-6)}-out`));
    expect(r.code).toBe(0);
    expect(r.stderr).toMatch(
      /dialect: warning: \S*index\.md: the link "SUB\/B\.MD" matches sub\/b\.md only if letter case is ignored; left as it is\n/,
    );
  });
});
