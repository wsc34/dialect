/**
 * Watch mode (WBS 7.2.4, FR-86, D-113): rebuilds on change, the preview server, live reload.
 */
import { mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { main } from '../src/main.js';
import { withReload, type Watching } from '../src/watch.js';

let dir: string;
let assets: URL;
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'dialect-watch-'));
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

let running: Watching | undefined;
afterEach(async () => {
  await running?.close();
  running = undefined;
});

function start(...argv: string[]): { watching: Watching; log: () => string } {
  let log = '';
  const result = main(argv, {
    stdout: () => undefined,
    stderr: (t) => (log += t),
    cwd: dir,
    assets,
    version: '0',
  });
  if (typeof result === 'number') throw new Error(`exited ${result}: ${log}`);
  running = result;
  return { watching: result, log: () => log };
}

/** A rebuild after `edit`, or a failure after `ms`. */
async function rebuiltAfter(watching: Watching, edit: () => void, ms = 5000): Promise<void> {
  const done = watching.rebuilt();
  edit();
  await Promise.race([
    done,
    new Promise((_, reject) => setTimeout(() => reject(new Error('no rebuild')), ms)),
  ]);
}

/** A raw GET, so the Host header can be set. */
function get(url: string, host?: string): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = request(
      { host: u.hostname, port: u.port, path: u.pathname, headers: host ? { host } : {} },
      (res) => {
        let body = '';
        res.on('data', (c: Buffer) => (body += c.toString('utf8')));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body }));
      },
    );
    req.on('error', reject);
    req.end();
  });
}

describe('dialect build notes.md --watch', () => {
  it('serves the page with a reload script, and rebuilds it on every save', async () => {
    writeFileSync(join(dir, 'w.md'), '# First\n');
    const { watching, log } = start('build', 'w.md', '--watch', '--port', '0');
    const url = await watching.ready;
    expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/w\.html$/);
    expect(log()).toContain(`dialect: watching `);
    expect(log()).toContain(`preview at ${url} (Ctrl+C to stop)`);

    const first = await get(url);
    expect(first.status).toBe(200);
    expect(first.body).toContain('<h1>First</h1>');
    expect(first.body).toContain('<script src="/__dialect/reload.js" defer></script>\n</head>');
    expect(first.body).toMatch(/script-src 'sha256-[^']+' 'self';.* connect-src 'self'"/);
    // The file on disk is a normal build.
    const disk = readFileSync(join(dir, 'w.html'), 'utf8');
    expect(disk).not.toMatch(/reload\.js|connect-src/);

    await rebuiltAfter(watching, () => writeFileSync(join(dir, 'w.md'), '# Second\n'));
    expect((await get(url)).body).toContain('<h1>Second</h1>');
    expect(log().match(/dialect: built w\.html/g)).toHaveLength(2);
  });

  it('tells open pages to reload after a rebuild', async () => {
    writeFileSync(join(dir, 'r.md'), '# R\n');
    const { watching } = start('build', 'r.md', '--watch', '--port', '0');
    const url = new URL(await watching.ready);
    const events = await fetch(new URL('/__dialect/events', url));
    expect(events.headers.get('content-type')).toBe('text/event-stream');
    const reader = (events.body as ReadableStream<Uint8Array>).getReader();
    let text = '';
    const sawReload = (async () => {
      while (!text.includes('event: reload')) {
        const { value, done } = await reader.read();
        if (done) break;
        text += new TextDecoder().decode(value);
      }
    })();
    await rebuiltAfter(watching, () => writeFileSync(join(dir, 'r.md'), '# R2\n'));
    await sawReload;
    expect(text).toContain('event: reload');
    await reader.cancel();
  });

  it('serves only the output file, and only to 127.0.0.1 or localhost (no DNS rebinding)', async () => {
    writeFileSync(join(dir, 's.md'), '# S\n');
    writeFileSync(join(dir, 'secret.txt'), 'private');
    const { watching } = start('build', 's.md', '--watch', '--port', '0');
    const url = new URL(await watching.ready);
    expect((await get(new URL('/secret.txt', url).href)).status).toBe(403);
    expect((await get(new URL('/s.md', url).href)).status).toBe(403);
    expect((await get(`${url.origin}/%2e%2e/%2e%2e/secret.txt`)).status).toBe(403);
    expect((await get(url.href, `evil.example:${url.port}`)).status).toBe(421);
    expect((await get(url.href, `localhost:${url.port}`)).status).toBe(200);
    const script = await get(new URL('/__dialect/reload.js', url).href);
    expect(script.body).toContain("new EventSource('/__dialect/events')");
  });

  it('serves the images beside the page too, so they show in the preview (A6-11d)', async () => {
    mkdirSync(join(dir, 'img'), { recursive: true });
    writeFileSync(join(dir, 'img', 'fig.png'), Buffer.from([137, 80, 78, 71]));
    writeFileSync(join(dir, 'i.md'), '# I\n\n![fig](img/fig.png)\n');
    const { watching } = start('build', 'i.md', '--watch', '--port', '0');
    const url = new URL(await watching.ready);
    expect((await get(new URL('/img/fig.png', url).href)).status).toBe(200);
    expect((await get(new URL('/i.md', url).href)).status).toBe(403);
  });

  it('serves files other than pages under a policy that runs nothing (M7 audit A7-03)', async () => {
    mkdirSync(join(dir, 'img'), { recursive: true });
    writeFileSync(
      join(dir, 'img', 'evil.svg'),
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
    );
    writeFileSync(join(dir, 'v.md'), '# V\n\n![e](img/evil.svg)\n');
    const { watching } = start('build', 'v.md', '--watch', '--port', '0');
    const url = new URL(await watching.ready);
    const svg = await fetch(new URL('/img/evil.svg', url));
    expect(svg.status).toBe(200);
    expect(svg.headers.get('content-security-policy')).toMatch(/default-src 'none'.*sandbox/);
    expect(svg.headers.get('x-content-type-options')).toBe('nosniff');
    // The page itself keeps its own policy, in its meta tag.
    expect((await fetch(url)).headers.get('content-security-policy')).toBeNull();
  });

  it('serves nothing through a link out of its folder (A6-01)', async () => {
    const outside = mkdtempSync(join(tmpdir(), 'dialect-outside-'));
    writeFileSync(join(outside, 'private.png'), Buffer.from([137, 80, 78, 71]));
    const base = mkdtempSync(join(dir, 'linked-'));
    symlinkSync(outside, join(base, 'linkdir'), 'junction'); // a junction needs no privilege on Windows
    writeFileSync(join(base, 'l.md'), '# L\n');
    const { watching } = start('build', join(base, 'l.md'), '--watch', '--port', '0');
    const url = new URL(await watching.ready);
    expect((await get(new URL('/linkdir/private.png', url).href)).status).toBe(403);
  });
});

describe('dialect build notes/ --site -o notes/out --watch', () => {
  it('rebuilds the site on a change, but not on its own output inside the input', async () => {
    const site = join(dir, 'site');
    mkdirSync(join(site, 'sub'), { recursive: true });
    writeFileSync(join(site, 'index.md'), '# Home\n\n[A](sub/a.md)\n');
    writeFileSync(join(site, 'sub', 'a.md'), '# A\n');
    const { watching, log } = start('build', 'site', '--site', '-o', 'site/out', '--watch', '--port', '0');
    const url = await watching.ready;
    expect(url).toMatch(/\/index\.html$/);
    expect((await get(url)).body).toContain('<a href="sub/a.html">A</a>');

    await rebuiltAfter(watching, () => writeFileSync(join(site, 'sub', 'a.md'), '# A changed\n'));
    expect((await get(new URL('sub/a.html', url).href)).body).toContain('<h1>A changed</h1>');
    const builds = (): number => (log().match(/dialect: built 2 pages/g) ?? []).length;
    expect(builds()).toBe(2);
    // Writing the output must not set off another build.
    await new Promise((r) => setTimeout(r, 400));
    expect(builds()).toBe(2);
    expect((await get(new URL('_dialect/dialect.css', url).href)).status).toBe(200);
    expect((await get(new URL('../index.md', url).href)).status).toBe(404); // outside: not served
  });
});

describe('options', () => {
  it.each([
    [['build', 'x.md', '--port', '80'], '--port is for --watch'],
    [['build', 'x.md', '--watch', '--port', 'abc'], '--port takes a port number (got "abc")'],
    [['build', 'x.md', '--watch', '--port', '70000'], '--port takes a port number (got "70000")'],
    [['build', 'x.md', '--watch', '-o', '-'], '--watch writes files; -o - is not allowed'],
  ])('%j is a usage error', (argv, text) => {
    writeFileSync(join(dir, 'x.md'), '# X\n');
    let stderr = '';
    const code = main(argv, {
      stdout: () => undefined,
      stderr: (t) => (stderr += t),
      cwd: dir,
      assets,
      version: '0',
    });
    expect(code).toBe(2);
    expect(stderr).toContain(text);
  });

  it('does not start watching when the first build fails', () => {
    const code = main(['build', 'missing.md', '--watch', '--port', '0'], {
      stdout: () => undefined,
      stderr: () => undefined,
      cwd: dir,
      assets,
      version: '0',
    });
    expect(code).toBe(2);
  });
});

describe('withReload', () => {
  it('widens a site page CSP just enough', () => {
    const page = `<head>\n<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'">\n</head>`;
    expect(withReload(page)).toBe(
      `<head>\n<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'">\n<script src="/__dialect/reload.js" defer></script>\n</head>`,
    );
  });
});
