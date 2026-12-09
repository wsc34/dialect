/**
 * What assistive technology and touch screens get, checked below the DOM (WBS 8.2.2, A2-09).
 * Chromium only: it is the engine whose DevTools protocol exposes both. The same checks by hand
 * (NVDA, VoiceOver, a real iPhone) are scripted in `docs/audits/M7-manual-checks.md`.
 *
 * - The tree as the browser's own accessibility tree exposes it to a screen reader: each
 *   row's `aria-owns` group (D-066) becomes its child, with level, position, set size and state.
 * - Swiping a bottom sheet away with real touch input, through the browser's touch pipeline
 *   (scrolling and `touch-action` included), not mouse events.
 */
import type { CDPSession } from '@playwright/test';
import { expect, test } from './support/harness.js';
import { openFromTree, treeNode } from './support/tree.js';

test.beforeEach(({ browserName }) => {
  test.skip(browserName !== 'chromium', 'uses the Chromium DevTools protocol');
});

interface AXNode {
  nodeId: string;
  ignored: boolean;
  role?: { value: string };
  name?: { value: string };
  properties?: { name: string; value: { value: unknown } }[];
  childIds?: string[];
  backendDOMNodeId?: number;
}

/** A readable outline of the accessibility tree under the first `tree` role in `selector`. */
async function axOutline(cdp: CDPSession, selector: string): Promise<string[]> {
  const { result } = await cdp.send('Runtime.evaluate', {
    expression: `document.querySelector(${JSON.stringify(selector)})`,
  });
  if (result.objectId === undefined) return [];
  const { node } = await cdp.send('DOM.describeNode', { objectId: result.objectId });
  const { nodes: all } = (await cdp.send('Accessibility.getFullAXTree')) as { nodes: AXNode[] };
  const byId = new Map(all.map((n) => [n.nodeId, n]));
  const start = all.find((n) => n.backendDOMNodeId === node.backendNodeId);
  const lines: string[] = [];
  const prop = (n: AXNode, key: string) => n.properties?.find((p) => p.name === key)?.value.value;
  const visit = (n: AXNode, depth: number) => {
    const role = n.role?.value ?? '';
    const shown = !n.ignored && ['tree', 'treeitem', 'group'].includes(role);
    if (shown) {
      const facts = [
        prop(n, 'level') !== undefined ? `level ${String(prop(n, 'level'))}` : '',
        prop(n, 'expanded') !== undefined ? (prop(n, 'expanded') ? 'expanded' : 'collapsed') : '',
      ].filter(Boolean);
      lines.push(
        `${'  '.repeat(depth)}${role}${n.name?.value ? ` "${n.name.value}"` : ''}${facts.length ? ` (${facts.join(', ')})` : ''}`,
      );
    }
    for (const id of n.childIds ?? []) {
      const child = byId.get(id);
      if (child) visit(child, shown ? depth + 1 : depth);
    }
  };
  if (start) visit(start, 0);
  return lines;
}

test('the outline tree reaches a screen reader as a nested tree, through aria-owns (D-066)', async ({
  page,
}) => {
  await page.goto('/demo/index.html');
  const tree = page.locator('#g-outline dl-tree').nth(1);
  await tree.scrollIntoViewIfNeeded();
  await expect(tree).toHaveAttribute('data-dl-ready', '');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Accessibility.enable');
  const id = await tree.getAttribute('id');
  const outline = await axOutline(cdp, `#${id ?? ''} [role="tree"]`);
  // The root is level 1, its children level 2 inside a group it owns, and so on; a collapsed
  // row exposes no children.
  // Each row's group is its child, so a screen reader reads levels, positions and state.
  expect(outline).toEqual([
    'tree "Computer systems"',
    '  treeitem "Computer systems" (level 1, expanded)',
    '    group',
    '      treeitem "4.6 Fundamentals of computer systems" (level 2)',
    '      treeitem "4.7 Fundamentals of computer organisation and architecture" (level 2, expanded)',
    '        group',
    '          treeitem "4.7.1 Internal hardware components of a computer" (level 3)',
    '          treeitem "4.7.3 The processor and its components" (level 3)',
  ]);
  // Collapsed, the row keeps its place and loses its children.
  await tree
    .getByRole('treeitem', { name: '4.7 Fundamentals of computer organisation and architecture' })
    .locator('.dl-disclosure')
    .click();
  expect((await axOutline(cdp, `#${id ?? ''} [role="tree"]`)).slice(3)).toEqual([
    '      treeitem "4.6 Fundamentals of computer systems" (level 2)',
    '      treeitem "4.7 Fundamentals of computer organisation and architecture" (level 2, collapsed)',
  ]);
});

test.describe('on a touch phone', () => {
  test.use({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true });

  test('a real touch swipe down the sheet header dismisses it; a short one springs back (A2-09)', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/demo/index.html');
    const tree = page.locator('#g-aqa-7517 dl-tree');
    await tree.scrollIntoViewIfNeeded();
    await expect(tree).toHaveAttribute('data-dl-ready', '');
    const title = '4.7 Fundamentals of computer organisation and architecture';
    await openFromTree(tree, title);
    const sheet = page.getByRole('dialog', { name: title });
    await expect(sheet).toBeVisible();
    const head = await page.locator('.dl-card-head').boundingBox();
    if (!head) throw new Error('no sheet header');
    const x = head.x + head.width / 2;
    const y = head.y + 12;
    const cdp = await page.context().newCDPSession(page);
    const swipe = async (distance: number, steps: number) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      for (let k = 1; k <= steps; k++)
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x, y: y + (distance * k) / steps }],
        });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    await swipe(40, 4);
    await expect(sheet).toBeVisible();
    await page.waitForFunction(
      () => !document.querySelector('dialog.dl-card')?.classList.contains('dl-dragging'),
    );
    await swipe(300, 10);
    await expect(sheet).toHaveCount(0);
    await expect(treeNode(tree, title)).toBeFocused();
  });
});
