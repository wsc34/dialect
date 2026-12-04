/**
 * Typeahead (WBS 3.2.3, 5.4.3; A2-16): the buffer's timeout runs on an injected clock, so the
 * behaviour is tested without waiting on the wall clock.
 */
import { describe, expect, it } from 'vitest';
import { Typeahead } from '../../src/runtime/typeahead.js';

const LABELS = ['Fundamentals', 'Finite state machines', 'Fetch', 'Networks', 'Abstraction'];

describe('Typeahead (A2-16)', () => {
  it('moves to the next label that starts with the typed characters', () => {
    let now = 0;
    const t = new Typeahead(() => now);
    expect(t.next('n', LABELS, 0)).toBe(3);
    now += 100;
    // Typed within the timeout: "ne" still matches Networks, from the current item.
    expect(t.next('e', LABELS, 3)).toBe(3);
  });

  it('cycles through items when one letter is pressed again', () => {
    let now = 0;
    const t = new Typeahead(() => now);
    expect(t.next('f', LABELS, 0)).toBe(1);
    now += 100;
    expect(t.next('f', LABELS, 1)).toBe(2);
    now += 100;
    expect(t.next('f', LABELS, 2)).toBe(0);
  });

  it('starts a new search once the buffer times out', () => {
    let now = 0;
    const t = new Typeahead(() => now, 500);
    expect(t.next('f', LABELS, 3)).toBe(0);
    now += 100;
    expect(t.next('i', LABELS, 0)).toBe(1); // "fi"
    now += 501;
    expect(t.next('a', LABELS, 1)).toBe(4); // a new search: "a"
  });

  it('is case-insensitive, ignores leading spaces, and gives undefined when nothing matches', () => {
    const t = new Typeahead(() => 0);
    expect(t.next('A', ['  abc', 'x'], 1)).toBe(0);
    expect(new Typeahead(() => 0).next('z', LABELS, 0)).toBeUndefined();
  });
});
