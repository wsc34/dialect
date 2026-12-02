/**
 * FR-18: a bug in one stage never blanks the page. Faults are injected with module mocks.
 */
import MarkdownIt from 'markdown-it';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compile, type MarkdownHost } from '../../src/compile.js';

const faults = vi.hoisted(() => ({ tree: false, link: false, diagram: false, scan: false, title: false }));

vi.mock('../../src/parse/tree.js', async (original) => {
  const real = await original<typeof import('../../src/parse/tree.js')>();
  return {
    ...real,
    parseTree: (...a: Parameters<typeof real.parseTree>) => (faults.tree ? boom() : real.parseTree(...a)),
  };
});
vi.mock('../../src/link.js', async (original) => {
  const real = await original<typeof import('../../src/link.js')>();
  return { ...real, link: (...a: Parameters<typeof real.link>) => (faults.link ? boom() : real.link(...a)) };
});
vi.mock('../../src/render/blocks.js', async (original) => {
  const real = await original<typeof import('../../src/render/blocks.js')>();
  return {
    ...real,
    renderDiagram: (...a: Parameters<typeof real.renderDiagram>) =>
      faults.diagram ? boom() : real.renderDiagram(...a),
  };
});
vi.mock('../../src/scan.js', async (original) => {
  const real = await original<typeof import('../../src/scan.js')>();
  return { ...real, scan: (...a: Parameters<typeof real.scan>) => (faults.scan ? boom() : real.scan(...a)) };
});
vi.mock('../../src/title.js', async (original) => {
  const real = await original<typeof import('../../src/title.js')>();
  return {
    ...real,
    makeTitle: (...a: Parameters<typeof real.makeTitle>) => (faults.title ? boom() : real.makeTitle(...a)),
  };
});

function boom(): never {
  throw new Error('injected fault');
}

const markdownIt = new MarkdownIt();
const host: MarkdownHost = { renderBlocks: (md) => markdownIt.render(md) };
const source = [
  'Intro.',
  '',
  '```tree',
  'R',
  '- P',
  '```',
  '',
  ':::page P',
  'Body.',
  '',
  '```diagram id=d',
  'box A',
  '```',
  ':::',
  '',
  'Outro.',
  '',
].join('\n');
const codes = (r: ReturnType<typeof compile>) => r.diagnostics.map((d) => d.code);

afterEach(() => {
  for (const key of Object.keys(faults) as (keyof typeof faults)[]) faults[key] = false;
});

describe('fault injection (FR-18)', () => {
  it('works normally with no faults', () => {
    const r = compile(source, host);
    expect(codes(r)).toEqual([]);
    expect(r.html).toContain('<dl-tree');
  });

  it('a parser bug shows that block as source; everything else renders', () => {
    faults.tree = true;
    const r = compile(source, host);
    expect(codes(r)).toEqual(['DL0901', 'DL0303']); // the page lost its node, so it is an orphan
    expect(r.diagnostics[0]?.span.start.line).toBe(3);
    expect(r.html).toContain(
      '<pre class="dl-source" id="dl_fallback0" data-language="tree"><code>```tree\nR\n- P\n```\n</code></pre>',
    );
    expect(r.html).toContain('<p>Intro.</p>');
    expect(r.html).toContain('<p>Outro.</p>');
    expect(r.html).toContain('<dl-diagram');
  });

  it('a page title bug shows the whole page as source', () => {
    faults.title = true;
    const r = compile(source, host);
    expect(codes(r)).toContain('DL0901');
    expect(r.html).toContain('data-language="page"><code>:::page P\nBody.');
    expect(r.html).toContain('<p>Outro.</p>');
  });

  it('a renderer bug shows that block as source and keeps the page balanced', () => {
    faults.diagram = true;
    const r = compile(source, host);
    expect(codes(r)).toEqual(['DL0901']);
    expect(r.html).toContain('data-language="diagram"><code>```diagram id=d\nbox A\n```\n</code></pre>');
    expect(r.html.indexOf('</dl-page>')).toBeGreaterThan(r.html.indexOf('data-language="diagram"'));
  });

  it('a link-pass bug keeps all content, without page links', () => {
    faults.link = true;
    const r = compile(source, host);
    expect(codes(r)).toEqual(['DL0901']);
    expect(r.html).toContain('Body.');
    expect(r.html).not.toContain('href="#');
  });

  it('a scanner bug shows the whole document as prose', () => {
    faults.scan = true;
    const r = compile(source, host);
    expect(codes(r)).toEqual(['DL0901']);
    expect(r.proseFallback).toBe(true);
    expect(r.html).toContain('<p>Intro.</p>');
    expect(r.html).toContain('Body.');
  });

  it('passes on errors thrown by the host itself', () => {
    const failing: MarkdownHost = {
      renderBlocks: () => {
        throw new Error('host failed');
      },
    };
    expect(() => compile(source, failing)).toThrow('host failed');
  });
});
