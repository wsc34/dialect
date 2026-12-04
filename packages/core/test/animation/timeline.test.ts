/**
 * Timeline precompute and serialisation (WBS 6.1.3; FR-65, FR-68, FR-71; ADR 004).
 */
import { readFileSync } from 'node:fs';
import MarkdownIt from 'markdown-it';
import { describe, expect, it } from 'vitest';
import type { DiagramLayout, Point, Timeline, TimelineData } from '../../src/ast.js';
import { keyframes, serialiseTimeline } from '../../src/animation/timeline.js';
import { compile, type MarkdownHost } from '../../src/compile.js';
import { buildGraph } from '../../src/diagram/graph.js';
import { layoutOf } from '../../src/diagram/layout.js';
import { link } from '../../src/link.js';
import { parse } from '../../src/parse/document.js';

const fixture = (name: string): string =>
  readFileSync(new URL(`../../../../demo/fixtures/${name}`, import.meta.url), 'utf8');
const md = (...lines: string[]): string => lines.join('\n') + '\n';
const timelines = (source: string): Timeline[] => Object.values(link(parse(source)).timelines);
const markdownIt = new MarkdownIt();
const host: MarkdownHost = { renderBlocks: (m) => markdownIt.render(m) };

describe('timeline: the reference sample (FR-65, FR-71)', () => {
  const doc = parse(fixture('aqa-7517.md'));
  const result = link(doc);
  const [t] = Object.values(result.timelines) as [Timeline];
  const diagram = doc.blocks
    .flatMap((b) => (b.type === 'page' ? b.children : [b]))
    .find((b) => b.type === 'diagram');
  const layout = diagram?.type === 'diagram' ? (layoutOf(buildGraph(diagram)) as DiagramLayout) : undefined;

  it('has one step per animation step, with captions, the start and each state after', () => {
    expect(t.name).toBe('Animation 1'); // the sample has no name=
    expect(t.start).toEqual({ pc: '0' });
    expect(t.steps.map((s) => s.caption)).toEqual([
      'Step 1: 0 moves PC → MAR',
      'Step 2: 0 moves MAR → Main Memory; read moves CU → Main Memory',
      'Step 3: inst moves Main Memory → MDR',
      'Step 4: inst moves MDR → CIR',
    ]);
    expect(t.steps.at(-1)?.after).toEqual({
      pc: '0',
      mar: '0',
      'main memory': '0',
      mdr: 'inst',
      cir: 'inst',
    });
  });

  it('gives each token its corner points, from source edge to destination edge, and keyframe offsets', () => {
    const tokens = t.steps.flatMap((s) => s.tokens);
    expect(tokens).toHaveLength(5);
    for (const k of tokens) {
      const [first, last] = [k.points[0] as Point, k.points.at(-1) as Point];
      const on = (p: Point, key: string): boolean => {
        const e = layout?.elements[key];
        return (
          !!e &&
          p.x >= e.x - 0.5 &&
          p.x <= e.x + e.width + 0.5 &&
          p.y >= e.y - 0.5 &&
          p.y <= e.y + e.height + 0.5
        );
      };
      expect(on(first, k.from), `${k.label} starts on ${k.from}`).toBe(true);
      expect(on(last, k.to), `${k.label} ends on ${k.to}`).toBe(true);
      expect(k.offsets[0]).toBe(0);
      expect(k.offsets.at(-1)).toBe(1);
      expect(k.offsets).toHaveLength(k.points.length);
      for (let i = 1; i < k.offsets.length; i++) {
        expect(k.offsets[i] as number).toBeGreaterThan(k.offsets[i - 1] as number);
        const [a, b] = [k.points[i - 1] as Point, k.points[i] as Point];
        expect(a.x === b.x || a.y === b.y).toBe(true); // orthogonal: every point is a corner
      }
    }
  });

  it('sends both step-2 tokens together, so they arrive together (FR-64 acceptance)', () => {
    expect(t.steps[1]?.tokens.map((k) => [k.label, k.from, k.to])).toEqual([
      ['0', 'mar', 'main memory'],
      ['read', 'cu', 'main memory'],
    ]);
    expect(t.durationMs).toBe(900); // one duration for the step: speed = length / duration per token
  });

  it('serialises to a small attribute in the compiled page (FR-71)', () => {
    const json = serialiseTimeline(t);
    expect(json.length).toBeLessThan(2048);
    const data = JSON.parse(json) as TimelineData;
    expect(data.v).toBe(1);
    expect(data.steps[0]?.tokens[0]).toEqual({
      k: 't',
      label: '0',
      from: 'pc',
      to: 'mar',
      points: t.steps[0]?.tokens[0]?.points.map((p) => [p.x, p.y]),
      offsets: [0, 1],
    });
    const html = compile(fixture('aqa-7517.md'), host).html;
    expect(html).toContain(' data-timeline="{&quot;v&quot;:1,');
  });

  it('is deterministic', () => {
    expect(serialiseTimeline(timelines(fixture('aqa-7517.md'))[0] as Timeline)).toBe(serialiseTimeline(t));
  });
});

describe('timeline: what travels', () => {
  it('drops an item with no route: no token, no change of state (DL0601)', () => {
    const [t] = timelines(
      md(
        '```diagram id=d',
        'box A',
        'box B',
        'box C',
        'wire A -> B',
        '```',
        '```animation for=d',
        'start: A = 1',
        '1: A -> C; A -> B',
        '```',
      ),
    ) as [Timeline];
    expect(t.steps[0]?.tokens.map((k) => k.to)).toEqual(['b']);
    expect(t.steps[0]?.after).toEqual({ a: '1', b: '1' });
  });

  it('a token to its own element, or on a diagram that is not drawn, has no points', () => {
    const own = timelines(
      md('```diagram id=d', 'box A', '```', '```animation for=d', '1: "x": A -> A', '```'),
    )[0];
    expect(own?.steps[0]?.tokens[0]).toMatchObject({ points: [], offsets: [], length: 0 });
    const flat = timelines(
      md(
        '```diagram id=d layout=flow',
        'box CPU: A',
        'box B',
        'wire A -> B',
        '```',
        '```animation for=d',
        '1: "x": A -> B',
        '```',
      ),
    )[0];
    expect(flat?.steps[0]?.tokens[0]).toMatchObject({ from: 'a', to: 'b', points: [], offsets: [] });
  });

  it('keeps signals and highlights, and gives unbound animations no timeline', () => {
    const r = link(
      parse(
        md(
          '```diagram id=d',
          'box A',
          'box B',
          'wire A <-> B',
          '```',
          '```animation for=d',
          '1: "go": A ~> B; highlight B',
          '```',
          '```animation for=nope',
          '1: A -> B',
          '```',
        ),
      ),
    );
    const all = Object.values(r.timelines);
    expect(all).toHaveLength(1);
    expect(all[0]?.steps[0]).toMatchObject({ highlights: ['b'], tokens: [{ kind: 'signal', label: 'go' }] });
  });
});

describe('timeline: serialisation is safe (NFR-06, D-041)', () => {
  const evil = '</dl-animation><script>alert(1)</script>"\'&';
  const source = md(
    '```diagram id=d',
    'box A',
    'box B',
    'wire A <-> B',
    '```',
    '```animation for=d',
    `start: A = "${evil.replace(/"/g, '')}", __proto__ = 1`,
    `1: "${evil.replace(/"/g, '')}": A -> B; __proto__ -> constructor`,
    '```',
  );

  it('escapes author text inside the attribute: no live tag, no attribute break-out', () => {
    const html = compile(source, host).html;
    const attr = /data-timeline="([^"]*)"/.exec(html)?.[1] ?? '';
    expect(attr).not.toMatch(/[<>"']/);
    expect(html).not.toMatch(/<script/i);
  });

  it('keeps element keys as own data, including prototype names', () => {
    const [t] = timelines(
      source
        .replace('box B', 'box B\nbox __proto__\nbox constructor')
        .replace('wire A <-> B', 'wire A <-> B\nwire __proto__ -> constructor'),
    ) as [Timeline];
    const data = JSON.parse(serialiseTimeline(t)) as TimelineData;
    expect(Object.hasOwn(data.start, '__proto__')).toBe(true);
    expect(Object.getPrototypeOf(data.start)).toBe(Object.prototype);
    expect(Object.keys(data.steps[0]?.after ?? {}).sort()).toEqual(['__proto__', 'a', 'b', 'constructor']);
  });
});

describe('keyframes (ADR 004)', () => {
  it('keeps corners only, drops repeats, and puts each corner at its share of the length', () => {
    const k = keyframes([
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 30, y: 0 },
      { x: 30, y: 10.004 },
      { x: 30, y: 20 },
    ]);
    expect(k.points).toEqual([
      { x: 0, y: 0 },
      { x: 30, y: 0 },
      { x: 30, y: 20 },
    ]);
    expect(k.offsets).toEqual([0, 0.6, 1]);
    expect(k.length).toBe(50);
  });

  it('keeps a point where the route turns back on itself', () => {
    const k = keyframes([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 4, y: 0 },
    ]);
    expect(k.points).toHaveLength(3);
    expect(k.offsets).toEqual([0, 0.625, 1]);
  });

  it('gives nothing for a route with no length', () => {
    expect(keyframes([])).toEqual({ points: [], offsets: [], length: 0 });
    expect(
      keyframes([
        { x: 1, y: 1 },
        { x: 1, y: 1 },
      ]),
    ).toEqual({ points: [], offsets: [], length: 0 });
  });
});

describe('timeline: an empty step pauses (FR-60)', () => {
  it('has no tokens, keeps the state and says so in its caption', () => {
    const [t] = timelines(
      md(
        '```diagram id=d',
        'box A',
        'box B',
        'wire A -> B',
        '```',
        '```animation for=d',
        'start: A = 1',
        '1: A -> B',
        '2:',
        '```',
      ),
    ) as [Timeline];
    expect(t.steps[1]).toEqual({
      caption: 'Step 2: pause',
      summary: 'pause',
      tokens: [],
      highlights: [],
      after: t.steps[0]?.after,
    });
  });
});
