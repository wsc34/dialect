/**
 * Finding and opening pages from a tree in either layout (WBS 5.4.3): the chart (default,
 * FR-25) or the outline (`layout=outline`, FR-21–FR-24).
 */
import type { Locator } from '@playwright/test';

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A label that is exactly `name`, allowing the word joiner before a card icon. */
const exactly = (name: string): RegExp => new RegExp(`^\\s*${escape(name)}[\\s\\u2060]*$`);
const labelled = (tree: Locator, name: string): Locator =>
  tree.page().locator('.dl-label', { hasText: exactly(name) });

/** The node that opens page `name`: a chart's focused node or leaf, or an outline's row. */
export function treeNode(tree: Locator, name: string): Locator {
  return tree.locator('.dl-chart-view .dl-has-page, [role="treeitem"]').filter({ has: labelled(tree, name) });
}

/**
 * Opens page `name` from a tree that has started, and returns the node that opened it. In a
 * chart, a node that also has children is focused first, then opened (FR-25).
 */
export async function openFromTree(tree: Locator, name: string): Promise<Locator> {
  if (await tree.locator('.dl-chart').count()) {
    // Drill down from the root to the node, through its ancestors and then itself if it has
    // children (read from the nested list the chart keeps).
    const path = await tree.locator(':scope > .dl-tree').evaluate((list, want) => {
      const text = (li: Element) =>
        li
          .querySelector(':scope > .dl-node .dl-label')
          ?.textContent?.replace(/[\s\u2060]+$/, '')
          .trim();
      const li = [...list.querySelectorAll('li')].find((l) => text(l) === want);
      const steps: string[] = [];
      for (let at = li; at; at = at.parentElement?.closest('li') ?? undefined) {
        if (at !== li || at.querySelector(':scope > ul')) steps.unshift(text(at) ?? '');
      }
      return steps.slice(1); // the root is in focus from the start
    }, name);
    for (const step of path) {
      // A step already taken (the node is in focus, or above it) has no child button.
      const child = tree.locator('.dl-chart-child[data-count]').filter({ has: labelled(tree, step) });
      if (await child.count()) await child.click();
    }
  }
  const node = treeNode(tree, name);
  await node.locator('.dl-label').click();
  return node;
}
