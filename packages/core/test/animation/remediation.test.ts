/**
 * M5 audit remediation (D-106): an animation and its diagram across a page's edge (A5-01,
 * DL0513), generated captions numbered by position (A5-03), and the static "Start:" line built
 * from the state the animation uses (A5-07).
 */
import MarkdownIt from 'markdown-it';
import { describe, expect, it } from 'vitest';
import { compile, type MarkdownHost } from '../../src/compile.js';
import { link } from '../../src/link.js';
import { parse } from '../../src/parse/document.js';

const md = (...lines: string[]): string => lines.join('\n') + '\n';
const markdownIt = new MarkdownIt();
const host: MarkdownHost = { renderBlocks: (m) => markdownIt.render(m) };
const codes = (source: string): string[] => link(parse(source)).diagnostics.map((d) => d.code);

const DIAGRAM = ['```diagram id=cpu', 'box PC', 'box MAR', 'wire PC -> MAR', '```'];
const ANIMATION = ['```animation for=cpu', 'start: PC = 0', '1: PC -> MAR', '```'];

describe('an animation and its diagram across a page edge (A5-01, DL0513)', () => {
  const cases = {
    'animation in a page, diagram outside': md(
      '- Tree',
      '  - Notes',
      ...DIAGRAM,
      ':::page Notes',
      ...ANIMATION,
      ':::',
    ),
    'diagram in a page, animation outside': md(
      '- Tree',
      '  - Notes',
      ':::page Notes',
      ...DIAGRAM,
      ':::',
      ...ANIMATION,
    ),
  };
  for (const [name, source] of Object.entries(cases)) {
    it(`${name}: a warning, and the step list without a player`, () => {
      expect(codes(source)).toContain('DL0513');
      const { html } = compile(source, host);
      expect(html).toMatch(/<dl-animation id="[^"]+" data-duration/); // no data-for
      expect(html).not.toContain('data-timeline');
      expect(html).toContain('0 moves PC → MAR. <span class="dl-step-after">After: MAR = 0.</span>');
    });
  }

  it('side by side, in a page or outside every page, binds as before', () => {
    const inPage = md('- Tree', '  - Notes', ':::page Notes', ...DIAGRAM, ...ANIMATION, ':::');
    for (const source of [inPage, md(...DIAGRAM, ...ANIMATION)]) {
      expect(codes(source)).not.toContain('DL0513');
      expect(compile(source, host).html).toContain('data-timeline');
    }
  });
});

describe('generated captions count steps by position (A5-03)', () => {
  it('after a gap, the caption says what the counter says', () => {
    const source = md(...DIAGRAM, '```animation for=cpu', '1: PC -> MAR', '5: PC -> MAR', '```');
    const t = Object.values(link(parse(source)).timelines)[0];
    expect(t?.steps.map((s) => s.caption)).toEqual(['Step 1: ? moves PC → MAR', 'Step 2: ? moves PC → MAR']);
    expect(compile(source, host).diagnostics.map((d) => d.code)).toContain('DL0505'); // the gap is still reported, by its written number
  });
});

describe('the static Start: line (A5-07)', () => {
  it('drops a value for an element the diagram lacks, as the player does', () => {
    const source = md(...DIAGRAM, '```animation for=cpu', 'start: Nope = 1, PC = 2', '1: PC -> MAR', '```');
    const { html } = compile(source, host);
    expect(html).toContain('<p class="dl-start">Start: PC = 2.</p>');
  });
});
