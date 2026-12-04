/**
 * A2-10: decoding a link's fragment never throws, so a host's odd link cannot stop a tree or a
 * card from upgrading.
 */
import { describe, expect, it } from 'vitest';
import { decodeFragment } from '../../src/runtime/hash.js';

describe('decodeFragment', () => {
  it('decodes escapes', () => {
    expect(decodeFragment('4-7%20cpu')).toBe('4-7 cpu');
  });

  it('keeps a fragment that does not decode as written', () => {
    expect(decodeFragment('100%')).toBe('100%');
    expect(decodeFragment('%E0%A4%A')).toBe('%E0%A4%A');
  });
});
