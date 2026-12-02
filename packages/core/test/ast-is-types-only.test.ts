import { describe, expect, it } from 'vitest';
import * as ast from '../src/ast.js';

describe('ast.ts', () => {
  it('contains types only, with no runtime code (WBS 1.2.4)', () => {
    expect(Object.keys(ast)).toEqual([]);
  });
});
