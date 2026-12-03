/**
 * Target size checks (WCAG 2.5.8, D-021; M2 audit A2-02): a target's box is at least `size`
 * square, and the pointer finds the target itself at its centre and near every corner, so no
 * neighbouring control covers part of it.
 */
import type { Locator } from '@playwright/test';
import { expect } from './harness.js';

export async function expectTargetSize(target: Locator, size: number): Promise<void> {
  const box = await target.boundingBox();
  if (!box) throw new Error('target is not rendered');
  expect(box.width, 'target width').toBeGreaterThanOrEqual(size);
  expect(box.height, 'target height').toBeGreaterThanOrEqual(size);
  const points = [
    [box.x + box.width / 2, box.y + box.height / 2],
    [box.x + 1, box.y + 1],
    [box.x + box.width - 1, box.y + 1],
    [box.x + 1, box.y + box.height - 1],
    [box.x + box.width - 1, box.y + box.height - 1],
  ];
  const hits = await target.evaluate(
    (el, pts) => pts.map(([x, y]) => el.contains(document.elementFromPoint(x ?? 0, y ?? 0))),
    points,
  );
  expect(hits, 'the target is hit at its centre and corners').toEqual(points.map(() => true));
}
