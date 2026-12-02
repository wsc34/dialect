/**
 * Card sizing and transition (WBS 3.3.5): FR-34 (72ch prose, diagrams up to 960 px, the body
 * scrolls under a fixed header) and the FR-30 transition from the node, skipped under reduced
 * motion.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './support/harness.js';

const LONG = 'The memory hierarchy';
const OUTER = '4.7 Fundamentals of computer organisation and architecture';
const INNER = '4.7.1 Internal hardware components of a computer';

interface Recorded {
  tag: string;
  frames: Keyframe[];
  duration: unknown;
}

async function open(page: Page, sample: string, name: string): Promise<void> {
  const tree = page.locator(`${sample} dl-tree`);
  await tree.scrollIntoViewIfNeeded();
  await expect(tree).toHaveAttribute('data-dl-ready', '');
  await tree.getByRole('treeitem', { name, exact: true }).locator('.dl-label').click();
  await expect(page.getByRole('dialog', { name })).toBeVisible();
}

const box = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((el) => el.getBoundingClientRect().toJSON() as DOMRect);

test.describe('sizing (FR-34)', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test.beforeEach(async ({ page, guard }) => {
    void guard;
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/demo/index.html');
  });

  test('prose keeps 72ch while a diagram may be wider, up to 960 px', async ({ page }) => {
    await open(page, '#g-long-page', LONG);
    const card = await box(page, 'dialog.dl-card');
    const prose = await box(page, '.dl-card-body > p');
    const figure = await box(page, '.dl-card-body .dl-figure');
    const measure = await page
      .locator('.dl-card-body > p')
      .first()
      .evaluate((p) => {
        const probe = document.createElement('span');
        probe.textContent = '0'.repeat(72);
        p.append(probe);
        const width = probe.getBoundingClientRect().width;
        probe.remove();
        return width;
      });
    expect(prose.width).toBeLessThanOrEqual(Math.ceil(measure));
    expect(figure.width).toBeGreaterThan(prose.width);
    expect(figure.width).toBeLessThanOrEqual(960);
    expect(card.width).toBeGreaterThan(760); // widened for the diagram
  });

  test('a card of prose alone stays narrow', async ({ page }) => {
    await open(page, '#g-nested-pages', INNER);
    expect((await box(page, 'dialog.dl-card')).width).toBeLessThanOrEqual(760);
  });

  test('the body scrolls while the header and Close stay in view', async ({ page }) => {
    await open(page, '#g-long-page', LONG);
    const dialog = page.getByRole('dialog');
    const head = await box(page, '.dl-card-head');
    const pageScroll = await page.evaluate(() => scrollY);
    const scrolled = await page.locator('.dl-card-body').evaluate((b) => {
      b.scrollTop = b.scrollHeight;
      return b.scrollTop;
    });
    expect(scrolled).toBeGreaterThan(200);
    expect(await box(page, '.dl-card-head')).toEqual(head);
    await expect(dialog.getByRole('button', { name: 'Close' })).toBeInViewport();
    await expect(dialog.getByRole('heading', { name: LONG })).toBeInViewport();
    await expect(dialog.getByText('Choosing the right balance')).toBeInViewport();
    expect(await page.evaluate(() => scrollY)).toBe(pageScroll); // the page behind did not move
  });
});

test.describe('transition (FR-30)', () => {
  test.beforeEach(async ({ page, guard }) => {
    void guard;
    // Record the script animations the card starts.
    await page.addInitScript(() => {
      const calls: { tag: string; frames: Keyframe[]; duration: unknown }[] = [];
      (window as unknown as { dlAnimations: typeof calls }).dlAnimations = calls;
      const original = Element.prototype.animate;
      Element.prototype.animate = function (this: Element, frames, options) {
        calls.push({
          tag: this.localName,
          frames: frames as Keyframe[],
          duration: typeof options === 'number' ? options : options?.duration,
        });
        return original.call(this, frames, options);
      };
    });
  });

  const animations = (page: Page): Promise<Recorded[]> =>
    page.evaluate(() => (window as unknown as { dlAnimations: Recorded[] }).dlAnimations);

  test('the card grows from the clicked node, and shrinks back towards it', async ({ page, browserName }) => {
    await page.goto('/demo/index.html');
    await open(page, '#g-aqa-7517', OUTER);
    const [opening] = (await animations(page)).filter((a) => a.tag === 'dialog');
    expect(opening?.duration).toBe(260);
    expect(String(opening?.frames[0]?.['transform'])).toMatch(/^translate\(.+\) scale\(/);
    expect(opening?.frames.at(-1)?.['transform']).toBe('none');

    await page.keyboard.press('Escape');
    // The modal closes at once and focus is back on the node; the card is still shrinking.
    const state = await page.evaluate(() => {
      const d = document.querySelector('dialog.dl-card') as HTMLDialogElement;
      return {
        open: d.open,
        from: d.style.getPropertyValue('--dl-from'),
        display: getComputedStyle(d).display,
      };
    });
    expect(state.open).toBe(false);
    expect(state.from).toMatch(/^translate\(.+\) scale\(/);
    // Chromium keeps the closed card on screen while it shrinks; Firefox and WebKit drop it at
    // once (no exit transitions out of the top layer yet), which is an acceptable fallback.
    if (browserName === 'chromium') expect(state.display).not.toBe('none');
    await expect(
      page.locator('#g-aqa-7517 dl-tree').getByRole('treeitem', { name: OUTER, exact: true }),
    ).toBeFocused();
    await expect(page.locator('dialog.dl-card')).toBeHidden();
  });

  test('reduced motion opens and closes the card without any transition', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/demo/index.html');
    await open(page, '#g-aqa-7517', OUTER);
    expect(await animations(page)).toEqual([]);
    await page.keyboard.press('Escape');
    const display = await page.evaluate(
      () => getComputedStyle(document.querySelector('dialog.dl-card') as Element).display,
    );
    expect(display).toBe('none');
  });

  test('on a phone the sheet slides up', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 740 });
    await page.goto('/demo/index.html');
    await open(page, '#g-aqa-7517', OUTER);
    const [opening] = (await animations(page)).filter((a) => a.tag === 'dialog');
    expect(opening?.frames[0]?.['transform']).toBe('translateY(100%)');
  });
});
