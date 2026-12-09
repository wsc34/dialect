/**
 * The `dialect build` command, single-file mode (WBS 7.2.1; FR-16, FR-84, FR-87; A1-20).
 *
 * Runs `main` in-process against stand-in runtime assets, so it needs no build. The browser
 * check of a real build from `file://` is e2e/cli-single-file.spec.ts.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { main, USAGE, type Io } from '../src/main.js';
import { markdownHost } from '../src/host.js';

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
});

describe('failures exit 2 with a clear message (FR-16, A1-20)', () => {
  it.each([
    [['build', 'missing.md'], 'dialect: error: cannot read missing.md: no such file or directory'],
    [['build', '.'], 'dialect: error: cannot read .: it is a directory'],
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
    [['build', 'a.md', 'b.md'], 'one input file at a time (got 2)'],
    [['build', 'a.md', '--nope'], "Unknown option '--nope'"],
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
