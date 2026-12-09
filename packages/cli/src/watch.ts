/**
 * Watch mode (WBS 7.2.4, FR-86, D-113): rebuild on change, and a preview server on 127.0.0.1
 * that reloads open pages through server-sent events.
 *
 * The files on disk are exactly what a normal build writes. Only the copies the server sends
 * carry a small reload script (`/__dialect/reload.js`), with their CSP widened to allow it and
 * its event stream (`script-src 'self'`, `connect-src 'self'`). The server listens on
 * 127.0.0.1 only, answers only requests addressed to 127.0.0.1 or localhost on its port (so a
 * web page cannot reach it by DNS rebinding), and serves only the output: the site's folder, or
 * for a single file that one file.
 */
import { watch as fsWatch, type FSWatcher } from 'node:fs';
import { readFile, realpath } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, isAbsolute, join, normalize, relative, sep } from 'node:path';
import { IMAGE } from './site.js';

export interface WatchOptions {
  /** The folder or file to watch. */
  readonly input: string;
  readonly inputIsDir: boolean;
  /** The folder the server serves (for a single file, the output file's folder). */
  readonly root: string;
  /** The page to open first, relative to `root` with `/`. */
  readonly start: string;
  /**
   * Serve only this file (single-file mode), and images under `root` so the page's relative
   * images show in the preview as they do from disk (A6-11d); not the rest of `root`.
   */
  readonly only?: string;
  /** Not watched, when inside the input (the output folder). */
  readonly ignore?: string;
  readonly port: number;
  /** Builds; called once at the start and after each batch of changes. */
  readonly build: () => void;
  readonly log: (text: string) => void;
}

export interface Watching {
  /** Resolves to the preview URL once the server listens; rejects if it cannot. */
  readonly ready: Promise<string>;
  /** Resolves after each rebuild has been announced to the open pages. */
  readonly rebuilt: () => Promise<void>;
  readonly close: () => Promise<void>;
}

/** Reloads the page on each rebuild; marks the page once it is listening (for tests). */
const RELOAD_JS = `const events = new EventSource('/__dialect/events');
events.addEventListener('open', () => document.documentElement.setAttribute('data-dl-live', ''));
events.addEventListener('reload', () => location.reload());
`;
const DEBOUNCE_MS = 40;

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.txt': 'text/plain; charset=utf-8',
};

export function startWatching(options: WatchOptions): Watching {
  const clients = new Set<ServerResponse>();
  let waiting: (() => void)[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;

  const rebuild = (): void => {
    timer = undefined;
    options.build();
    for (const c of clients) c.write('event: reload\ndata: \n\n');
    const done = waiting;
    waiting = [];
    for (const d of done) d();
  };

  let port = options.port;
  const server = createServer((req, res) => {
    const host = req.headers.host ?? '';
    if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) {
      res.writeHead(421).end();
      return;
    }
    void serve(req, res, options, clients);
  });
  const ready = new Promise<string>((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port, '127.0.0.1', () => {
      const address = server.address();
      port = typeof address === 'object' && address !== null ? address.port : options.port;
      resolve(`http://127.0.0.1:${port}/${options.start.split('/').map(encodeURIComponent).join('/')}`);
    });
  });

  let watcher: FSWatcher | undefined;
  const ignored = options.ignore === undefined ? undefined : relative(options.input, options.ignore);
  const target = options.inputIsDir ? options.input : join(options.input, '..');
  const file = options.inputIsDir ? undefined : relative(target, options.input);
  watcher = fsWatch(target, { recursive: options.inputIsDir }, (_event, name) => {
    if (name === null) return;
    const changed = normalize(String(name));
    if (file !== undefined && changed !== file) return;
    if (changed.split(sep).some((p) => p.startsWith('.') || p === 'node_modules')) return;
    if (ignored && (changed === ignored || changed.startsWith(ignored + sep))) return;
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(rebuild, DEBOUNCE_MS);
  });

  void ready.then(
    (url) => options.log(`dialect: watching ${options.input}; preview at ${url} (Ctrl+C to stop)\n`),
    () => undefined,
  );

  return {
    ready,
    rebuilt: () => new Promise((resolve) => waiting.push(resolve)),
    close: async () => {
      if (timer !== undefined) clearTimeout(timer);
      watcher?.close();
      watcher = undefined;
      for (const c of clients) c.end();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

async function serve(
  req: IncomingMessage,
  res: ServerResponse,
  options: WatchOptions,
  clients: Set<ServerResponse>,
): Promise<void> {
  const root = options.root;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405).end();
    return;
  }
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  if (url.pathname === '/__dialect/events') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
    res.write(': connected\n\n');
    clients.add(res);
    // The response's close, not the request's: a GET's request closes once it has been read.
    res.on('close', () => clients.delete(res));
    return;
  }
  if (url.pathname === '/__dialect/reload.js') {
    res.writeHead(200, { 'content-type': TYPES['.js'] ?? '', 'cache-control': 'no-store' }).end(RELOAD_JS);
    return;
  }
  let path: string;
  try {
    path = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }
  if (path.endsWith('/')) path += 'index.html';
  const file = normalize(join(root, path));
  const rel = relative(root, file);
  const outside = rel.startsWith('..') || path.includes('\0');
  const relPath = rel.split(sep).join('/');
  if (outside || (options.only !== undefined && relPath !== options.only && !IMAGE.test(relPath))) {
    res.writeHead(403).end();
    return;
  }
  try {
    // Follow no link out of the root (A6-01): compare real paths, so a linked file or folder
    // inside the root cannot serve something outside it.
    const real = relative(await realpath(root), await realpath(file));
    if (real.startsWith('..') || isAbsolute(real)) {
      res.writeHead(403).end();
      return;
    }
    const body = await readFile(file);
    const type = TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream';
    const html = type.startsWith('text/html');
    const out = html ? withReload(body.toString('utf8')) : body;
    // Anything that is not a page may run nothing and fetch nothing (A7-03): an author's SVG,
    // served from the input folder in single-file mode, cannot run its scripts when opened.
    const sandbox = html
      ? {}
      : { 'content-security-policy': NOT_A_PAGE, 'x-content-type-options': 'nosniff' };
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store', ...sandbox }).end(out);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not found\n');
  }
}

/** The policy for every served file that is not a page. */
const NOT_A_PAGE = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src 'self'; sandbox";

/** The served copy of a page: the reload script added, and its CSP widened just for it. */
export function withReload(html: string): string {
  const csp = html.replace(
    /(<meta http-equiv="Content-Security-Policy" content=")([^"]*)(")/,
    (_, open: string, policy: string, close: string) => {
      const widened = policy
        .split('; ')
        .map((d) => (d.startsWith('script-src ') && !d.includes("'self'") ? `${d} 'self'` : d))
        .concat("connect-src 'self'")
        .join('; ');
      return open + widened + close;
    },
  );
  return csp.replace('</head>', '<script src="/__dialect/reload.js" defer></script>\n</head>');
}
