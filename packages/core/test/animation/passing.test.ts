/**
 * Tokens passing on one wire (DR5-01, D-115): two tokens of one step that travel the same stretch
 * in opposite directions keep to their right-hand sides, so neither hides the other.
 */
import { describe, expect, it } from 'vitest';
import type { Point, Token } from '../../src/ast.js';
import { keepApart, keyframes, PASSING_OFFSET } from '../../src/animation/timeline.js';

const token = (label: string, ...pts: [number, number][]): Token => {
  const { points, offsets, length } = keyframes(pts.map(([x, y]) => ({ x, y })));
  return { kind: 'transfer', label, from: 'a', to: 'b', points, offsets, length };
};
const xy = (t: Token): [number, number][] => t.points.map((p: Point) => [p.x, p.y]);
const o = PASSING_OFFSET;

describe('keepApart', () => {
  it('moves a head-on pair to opposite sides of a short wire (a swap)', () => {
    const [east, west] = keepApart([token('3', [96, 96], [120, 96]), token('8', [120, 96], [96, 96])]);
    // Screen coordinates: travelling east, the right-hand side is down (+y); west, it is up.
    expect(xy(east as Token)).toEqual([
      [96, 96 + o],
      [120, 96 + o],
    ]);
    expect(xy(west as Token)).toEqual([
      [120, 96 - o],
      [96, 96 - o],
    ]);
    // The pills (20 high) now clear each other.
    expect(2 * o).toBeGreaterThan(20);
  });

  it('does the same on a vertical wire', () => {
    const [down, up] = keepApart([token('a', [50, 0], [50, 80]), token('b', [50, 80], [50, 0])]);
    expect(xy(down as Token)).toEqual([
      [50 - o, 0],
      [50 - o, 80],
    ]);
    expect(xy(up as Token)).toEqual([
      [50 + o, 80],
      [50 + o, 0],
    ]);
  });

  it('keeps a whole bent route parallel to its wires, with a mitred corner', () => {
    const [bent, straight] = keepApart([
      token('a', [0, 0], [100, 0], [100, 50]),
      token('b', [100, 0], [0, 0]),
    ]);
    expect(xy(bent as Token)).toEqual([
      [0, o],
      [100 - o, o],
      [100 - o, 50],
    ]);
    expect(xy(straight as Token)).toEqual([
      [100, -o],
      [0, -o],
    ]);
    expect((bent as Token).offsets.at(-1)).toBe(1);
  });

  it('leaves tokens alone that go the same way, do not overlap, or are on other lines', () => {
    const same = [token('a', [0, 0], [100, 0]), token('b', [20, 0], [100, 0])];
    expect(keepApart(same)).toEqual(same);
    const apart = [token('a', [0, 0], [40, 0]), token('b', [100, 0], [60, 0])];
    expect(keepApart(apart)).toEqual(apart);
    const parallel = [token('a', [0, 0], [100, 0]), token('b', [100, 30], [0, 30])];
    expect(keepApart(parallel)).toEqual(parallel);
    const touching = [token('a', [0, 0], [50, 0]), token('b', [100, 0], [50, 0])];
    expect(keepApart(touching)).toEqual(touching);
  });

  it('moves only the tokens that meet head-on', () => {
    const third = token('c', [0, 200], [100, 200]);
    const out = keepApart([token('a', [0, 0], [100, 0]), token('b', [100, 0], [0, 0]), third]);
    expect(out[2]).toBe(third);
    expect(xy(out[0] as Token)[0]).toEqual([0, o]);
  });

  it('leaves tokens that do not move', () => {
    const still = token('x');
    expect(keepApart([still, token('a', [0, 0], [10, 0])])[0]).toBe(still);
  });
});
