import { readdirSync, readFileSync } from 'node:fs';
import MarkdownIt from 'markdown-it';
import { describe, expect, it } from 'vitest';
import { compile, type MarkdownHost } from '../src/compile.js';
import { attr, text } from '../src/render/html.js';

/** The reference host: markdown-it with raw HTML escaped (its default, D-016). */
const markdownIt = new MarkdownIt();
const host: MarkdownHost = { renderBlocks: (md) => markdownIt.render(md) };
const fixtures = new URL('../../../demo/fixtures/', import.meta.url);
const fixture = (name: string) => readFileSync(new URL(name, fixtures), 'utf8');
const md = (...lines: string[]) => lines.join('\n') + '\n';

describe('compile: reference sample (2.5.1 acceptance)', () => {
  const result = compile(fixture('aqa-7517.md'), host, { file: 'aqa-7517.md' });

  it('renders readable static HTML: tree links, the page with its table, diagram and animation', () => {
    // Step 2 sends two values to Main Memory: one info diagnostic (FR-64, D-024).
    expect(result.diagnostics.map((d) => d.code)).toEqual(['DL0606']);
    expect(result.proseFallback).toBe(false);
    const { html } = result;
    expect(html).toContain(
      '<a class="dl-node dl-link" href="#4-7-fundamentals-of-computer-organisation-and-architecture"><span class="dl-label">4.7 Fundamentals of computer organisation and architecture<span class="dl-icon-after" aria-hidden="true">&#8288;<svg class="dl-icon dl-card-icon"',
    );
    expect(html).toContain('<dl-page id="4-7-fundamentals-of-computer-organisation-and-architecture">');
    expect(html).toMatch(/<table>[\s\S]*<\/table>/);
    expect(html).toMatch(/<figcaption id="[^"]+-name">Diagram of CPU and Main Memory<\/figcaption>/);
    expect(html).toContain(
      '<dl-animation id="dl_animation0" data-for="dl_diagram0" data-duration="900" data-hold="300" data-timeline="{&quot;v&quot;:1,',
    );
    // The static step list shows the value that moves and the state after (6.3.1, A1-21).
    expect(html).toContain(
      '<li>0 moves MAR → Main Memory; read moves CU → Main Memory. <span class="dl-step-after">After: Main Memory = 0.</span></li>',
    );
  });

  it('matches the HTML snapshot', async () => {
    await expect(result.html).toMatchFileSnapshot('__snapshots__/html/aqa-7517.html');
  });

  it('is deterministic (NFR-09)', () => {
    expect(compile(fixture('aqa-7517.md'), host).html).toBe(result.html);
  });
});

describe('compile: one prose pass (R-18)', () => {
  it('resolves a reference link defined after a Dialect block, and inside a page', () => {
    const { html, proseFallback } = compile(
      md(
        'See [the spec][s].',
        '',
        '```tree',
        'R',
        '- P',
        '```',
        '',
        ':::page P',
        'Also [here][s].',
        ':::',
        '',
        '[s]: https://example.com/spec',
      ),
      host,
    );
    expect(proseFallback).toBe(false);
    expect(html.match(/<a href="https:\/\/example.com\/spec">/g)).toHaveLength(2);
  });

  it('keeps a page body inside its page, with nested pages in order', () => {
    const { html } = compile(fixture('nested-pages.md'), host);
    const outer = html.indexOf('<dl-page id="4-7-fundamentals');
    const inner = html.indexOf('<dl-page id="4-7-1-internal');
    const table = html.indexOf('<table>');
    const closeOuter = html.lastIndexOf('</section></dl-page>');
    expect(outer).toBeGreaterThan(0);
    expect(outer < inner && inner < table && table < closeOuter).toBe(true);
    expect(html).toContain('<h3 id="4-7-1-internal-hardware-components-of-a-computer-title">');
  });

  it('avoids a placeholder that occurs in the source', () => {
    const { html, proseFallback } = compile(
      md('dlblockmarker0 is text.', '```tree', 'R', '```', 'After.'),
      host,
    );
    expect(proseFallback).toBe(false);
    expect(html).toContain('<p>dlblockmarker0 is text.</p>');
    expect(html).toContain('<p>After.</p>');
  });

  it('falls back to one render per chunk if a placeholder is swallowed', () => {
    const htmlHost: MarkdownHost = { renderBlocks: (s) => new MarkdownIt({ html: true }).render(s) };
    const { html, proseFallback } = compile(
      md('<!-- unclosed comment', '', '```tree', 'R', '```', '', 'After.'),
      htmlHost,
    );
    expect(proseFallback).toBe(true);
    expect(html).toContain('<dl-tree id="dl_tree0"');
  });
});

describe('compile: pages', () => {
  it('renders orphans as collapsible <details>, duplicates and untitled pages inline', () => {
    const { html } = compile(
      md(':::page Orphan', 'o', ':::', ':::page Orphan', 'd', ':::', ':::page', 'u', ':::'),
      host,
    );
    expect(html).toContain('<details class="dl-page dl-orphan" id="orphan"><summary>Orphan</summary>');
    expect(html).toContain('<section class="dl-page dl-duplicate" id="orphan-2"><h2>Orphan</h2>');
    expect(html).toContain('<section class="dl-page dl-untitled"><h2>Untitled page</h2>');
  });

  it('keeps page slugs and internal ids apart', () => {
    const { html } = compile(md('```tree', 'tree0', '```', ':::page tree0', ':::'), host);
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(expect.arrayContaining(['dl_tree0', 'tree0']));
  });

  it('shows unbound animations and broken blocks as source', () => {
    const { html } = compile(
      md('```animation for=nope', '1: A -> B', '```', '```animation', '1: A -> B', '```'),
      host,
    );
    expect(html.match(/<pre class="dl-source"/g)).toHaveLength(2);
    expect(html).toContain('<code>```animation for=nope\n1: A -&gt; B\n```\n</code>');
  });
});

describe('compile: author content is escaped everywhere (FR-06, NFR-06)', () => {
  const evil = '<img src=x onerror=alert(1)><script>alert(1)</script>';
  const source = md(
    `Prose ${evil} and [x](javascript:alert(1)).`,
    '',
    '```tree',
    `Root ${evil}`,
    `- Item "quoted" ${evil}`,
    '```',
    '',
    `:::page Item "quoted" ${evil}`,
    ':::',
    '',
    `\`\`\`diagram id=d title="${evil.replace(/"/g, '')}"`,
    `box "${evil.replace(/"/g, '')}"`,
    'box B',
    `wire "${evil.replace(/"/g, '')}" -> B`,
    '```',
    '',
    `\`\`\`animation for=d name="${evil.replace(/"/g, '')}"`,
    `start: B = "${evil.replace(/"/g, '')}"`,
    `1: caption "${evil.replace(/"/g, '')}"`,
    '```',
  );
  const { html } = compile(source, host);

  it('never emits a live tag, handler or javascript: URL', () => {
    // Real tags, with quoted attribute values blanked (escaped author text inside them is inert).
    const tags = (html.match(/<[a-z][^>]*>/gi) ?? []).map((t) => t.replace(/"[^"]*"/g, '""'));
    expect(tags.filter((t) => /^<(script|img|iframe|object)/i.test(t))).toEqual([]);
    expect(tags.filter((t) => /\son[a-z]+=/i.test(t))).toEqual([]);
    expect(html).not.toMatch(/href="javascript:/i);
    expect(html).toContain('&lt;script&gt;');
  });

  it('never emits an inline style or event handler attribute (CSP)', () => {
    for (const name of readdirSync(fixtures).filter((n) => n.endsWith('.md'))) {
      const out = compile(fixture(name), host).html;
      expect(out).not.toMatch(/\sstyle=|\son[a-z]+=/i);
    }
  });

  it('escapes author text in animation names', () => {
    expect(html).toContain(
      '<p class="dl-animation-name">&lt;img src=x onerror=alert(1)&gt;&lt;script&gt;alert(1)&lt;/script&gt;</p>',
    );
    const quoted = compile(
      md('```diagram id=d', 'box A', '```', '```animation for=d name="say \\"hi\\" & \'bye\'"', '```'),
      host,
    ).html;
    expect(quoted).toContain('<p class="dl-animation-name">say "hi" &amp; \'bye\'</p>');
  });

  it('escapes attribute values and replaces NUL (A1-08)', () => {
    expect(attr(`a"b'c<&`)).toBe('a&quot;b&#39;c&lt;&amp;');
    expect(text('a\u0000b')).toBe('a�b');
    expect(attr('a\u0000b')).toBe('a�b');
    const out = compile(md('```tree', 'R\u0000x', '```'), host).html;
    expect(out).not.toContain('\u0000');
  });

  it('creates no landmarks in the static markup (D-057)', () => {
    // A named section or form is a region landmark; a labelled diagram image is not.
    expect(compile(fixture('aqa-7517.md'), host).html).not.toMatch(
      /<(nav|main|aside|header|footer)\b|<(section|form)\b[^>]*aria-label/,
    );
  });
});

describe('compile: idPrefix (several documents on one page)', () => {
  it('prefixes every id and link, so two documents never share an id', () => {
    const a = compile(fixture('aqa-7517.md'), host, { idPrefix: 'aqa' }).html;
    const b = compile(fixture('nested-pages.md'), host, { idPrefix: 'nested' }).html;
    const ids = [...(a + b).matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(a).toContain('href="#aqa_4-7-fundamentals-of-computer-organisation-and-architecture"');
    expect(a).toContain('<dl-page id="aqa_4-7-fundamentals-of-computer-organisation-and-architecture">');
    expect(a).toContain('data-for="dl_aqa_diagram0"');
    const links = [...a.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
    for (const target of links) expect(ids).toContain(target);
  });

  it('rejects an invalid prefix', () => {
    expect(() => compile('x', host, { idPrefix: 'Bad_Prefix' })).toThrow(RangeError);
  });
});

describe('compile: lines a diagram or animation could not use stay visible (A1-06, FR-18)', () => {
  it('shows a broken diagram line as written', () => {
    const out = compile(md('```diagram id=d', 'box A', 'wire <script>x</script>', '```'), host).html;
    expect(out).toContain(
      '<div class="dl-not-understood"><p>Not understood (shown as written):</p><ul><li><code>wire &lt;script&gt;x&lt;/script&gt;</code></li></ul></div>',
    );
  });

  it('shows a broken step item as written, once per line', () => {
    const out = compile(
      md(
        '```diagram id=d',
        'box A',
        'box B',
        '```',
        '```animation for=d',
        '1: <svg onload=1> -> B; also bad',
        '2: A -> C',
        '```',
      ),
      host,
    ).html;
    expect(out).toContain('<li><code>1: &lt;svg onload=1&gt; -&gt; B; also bad</code></li>');
    expect(out).toContain('<li><code>2: A -&gt; C</code></li>');
    expect(out.match(/<li><code>1:/g)).toHaveLength(1);
  });
});

describe('compile: one prose pass resists a spelled-out placeholder (A1-07)', () => {
  const spoof = md(
    '[x]',
    '',
    'd&#108;blockmarker0',
    '',
    '```tree',
    'R',
    '```',
    '',
    'd&#108;blockmarkerq0',
    '',
    '[x]: https://example.com',
  );

  it('keeps one pass, so reference links still resolve across blocks', () => {
    const r = compile(spoof, host);
    expect(r.proseFallback).toBe(false);
    expect(r.html).toContain('<a href="https://example.com">x</a>');
    expect(r.html).toContain('dlblockmarker0');
    expect(r.diagnostics.map((d) => d.code)).toEqual([]);
  });

  it('reports DL0902 when it must render in pieces', () => {
    const swallowing: MarkdownHost = {
      renderBlocks: (s) => markdownIt.render(s.replace(/dlblockmarker\w*/g, '')),
    };
    const r = compile(md('a', '```tree', 'R', '```', 'b'), swallowing);
    expect(r.proseFallback).toBe(true);
    expect(r.diagnostics.map((d) => d.code)).toEqual(['DL0902']);
  });
});

describe('compile: tree nodes (WBS 3.2.1, FR-21)', () => {
  it('makes exactly one control among the 15 nodes of the reference sample', () => {
    const out = compile(fixture('aqa-7517.md'), host).html;
    const tree = out.slice(out.indexOf('<dl-tree'), out.indexOf('</dl-tree>'));
    expect(tree.match(/class="dl-node[^"]*"/g)).toHaveLength(15);
    expect(tree.match(/<a /g)).toHaveLength(1);
    expect(tree.match(/<button|tabindex=/g)).toBeNull();
  });

  it('marks linked nodes with the card icon, never colour alone', () => {
    const out = compile(fixture('aqa-7517.md'), host).html;
    expect(out.match(/dl-card-icon/g)).toHaveLength(1);
    expect(out).toMatch(
      /<a class="dl-node dl-link"[^>]*>.*?<svg class="dl-icon dl-card-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">/,
    );
  });

  it('links each node to a page id that exists (FR-93 without JavaScript)', () => {
    for (const name of ['aqa-7517.md', 'nested-pages.md', 'duplicate-pages.md']) {
      const out = compile(fixture(name), host).html;
      const ids = new Set([...out.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
      for (const m of out.matchAll(/href="#([^"]+)"/g)) expect(ids).toContain(m[1]);
    }
  });
});

describe('compile: forced theme (WBS 4.1.2, FR-05)', () => {
  it('wraps the document in its theme when front matter forces one', () => {
    for (const theme of ['light', 'dark']) {
      const { html } = compile(`---\ntheme: ${theme}\n---\n\n# Notes\n`, host);
      expect(html.startsWith(`<div class="dl-theme dl-theme-${theme}">\n`)).toBe(true);
      expect(html.trimEnd().endsWith('</div>')).toBe(true);
    }
  });

  it('adds nothing without one, or for a reserved name', () => {
    expect(compile('# Notes\n', host).html).toBe(markdownIt.render('# Notes\n'));
    expect(compile('---\ntheme: ocean\n---\n\n# Notes\n', host).html).not.toContain('dl-theme');
  });
});

describe('compile: diagram style (D-120)', () => {
  const doc = '# Notes\n';
  const blueprint = '---\ndiagram-style: blueprint\n---\n\n# Notes\n';
  it('wraps the document in the blueprint style from front matter or the option', () => {
    expect(compile(blueprint, host).html.startsWith('<div class="dl-style-blueprint">\n')).toBe(true);
    expect(compile(doc, host, { diagramStyle: 'blueprint' }).html).toBe(
      `<div class="dl-style-blueprint">\n${markdownIt.render(doc)}</div>\n`,
    );
  });

  it('lets front matter win over the option', () => {
    const classic = '---\ndiagram-style: classic\n---\n\n# Notes\n';
    expect(compile(classic, host, { diagramStyle: 'blueprint' }).html).not.toContain('dl-style');
    expect(compile(blueprint, host, { diagramStyle: 'classic' }).html).toContain('dl-style-blueprint');
  });

  it('adds nothing for classic, the default, so existing output is unchanged', () => {
    expect(compile(doc, host, { diagramStyle: 'classic' }).html).toBe(markdownIt.render(doc));
    expect(compile(doc, host).html).toBe(markdownIt.render(doc));
  });

  it('shares one wrapper with a forced theme', () => {
    const both = '---\ntheme: dark\ndiagram-style: blueprint\n---\n\n# Notes\n';
    expect(
      compile(both, host).html.startsWith('<div class="dl-theme dl-theme-dark dl-style-blueprint">\n'),
    ).toBe(true);
  });

  it('ignores an unknown option value from a JavaScript caller', () => {
    const odd = { diagramStyle: 'neon' } as unknown as Parameters<typeof compile>[2];
    expect(compile(doc, host, odd).html).toBe(markdownIt.render(doc));
  });
});
