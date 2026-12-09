/**
 * Page cards: WBS 3.3.1 (FR-30 modal card, FR-35 lazy content) and 3.3.2 (FR-31 card stack).
 *
 * - Each top-level card page (`<dl-page>`) copies its section's content into an inert
 *   `<template>` as soon as the runtime starts, so before any open the document holds no built
 *   card content (FR-35). Pages nested inside it (D-008) are registered from inside that
 *   template. The empty section stays: printing (FR-92) restores it for the printout only.
 * - One `CardManager` per document answers `dl-page-request` events for card pages: it cancels
 *   the request (so the tree's in-page jump does not happen) and opens a native `<dialog>`
 *   (D-018) holding a fresh copy of the page.
 * - Inside a card, a nested page shows as a link, and any link to a card page opens that page
 *   on top of the stack (D-019). Back shows the card below; Close (or Esc, or the backdrop)
 *   closes the whole stack and returns focus to the tree item that opened the first card.
 *
 * No HTML strings and no inline styles (D-041): elements are created through the DOM.
 */
import { decodeFragment } from './hash.js';
import { PAGE_REQUEST, type PageRequestDetail } from './events.js';
import { watchTables } from './tables.js';
import { icon } from './icon.js';

const CLOSE_ICON =
  'M6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12 19 6.4 17.6 5 12 10.6z';
const BACK_ICON = 'M20 11H7.8l5.6-5.6L12 4l-8 8 8 8 1.4-1.4L7.8 13H20z';
const CARD_ICON = 'M4 6h11v12H4zM17 8h3v12H9v-2h11z';
/** Below 640 px the card is a bottom sheet (FR-33). */
let sheetQuery: MediaQueryList | undefined;
/** Whether the card is a bottom sheet now; the query is made on first use, not at import (A2-10). */
const isSheet = (): boolean => (sheetQuery ??= matchMedia('(max-width: 639.98px)')).matches;
/**
 * What Tab can reach in a card (A2-11): natively focusable elements, any `tabindex` (those set to
 * -1 are filtered out by `tabIndex`), and only a `details`'s first `summary`.
 */
const FOCUSABLE = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'iframe',
  'audio[controls]',
  'video[controls]',
  '[contenteditable]:not([contenteditable="false"])',
  'details > summary:first-of-type',
  '[tabindex]',
].join(', ');

/** A tree that has not started: its static list will be replaced or restyled when it does. */
const UNSTARTED = 'dl-tree:not([data-dl-ready])';

/** A tree host that can start and show its node for a page (elements.ts, A4-01). */
interface Revealer {
  reveal(id: string): HTMLElement | undefined;
}

/** Where a card page's content is held: a template's fragment, or a section inside one. */
interface CardSource {
  readonly id: string;
  readonly root: ParentNode;
}

/** A top-level page whose section is emptied while the runtime runs. */
interface HeldSection {
  readonly template: HTMLTemplateElement;
  readonly section: HTMLElement;
}

interface Parts {
  readonly dialog: HTMLDialogElement;
  readonly head: HTMLElement;
  readonly body: HTMLElement;
  readonly back: HTMLButtonElement;
}

class CardManager {
  private static instance: CardManager | undefined;

  static for(doc: Document): CardManager {
    CardManager.instance ??= new CardManager(doc);
    return CardManager.instance;
  }

  static existing(): CardManager | undefined {
    return CardManager.instance;
  }

  private readonly pages = new Map<string, CardSource>();
  /** The theme forced on each page's document (FR-05): the card, outside it, takes it too. */
  private readonly themes = new Map<string, 'dl-theme-light' | 'dl-theme-dark'>();
  /** Pages whose document draws diagrams in the blueprint style (D-120): the card does too. */
  private readonly blueprint = new Set<string>();
  private readonly held: HeldSection[] = [];
  private parts: Parts | undefined;
  /** Page ids, bottom card first. */
  private stack: string[] = [];
  private trigger: HTMLElement | undefined;
  /** The bottom card came from the URL the page loaded with, so it has no entry of its own. */
  private fromLoad = false;
  /** Going back past the stack's entries, to close it. */
  private closing = false;
  /** A card asked for while that traversal is still pending: opened when it lands. */
  private pending: { id: string; trigger: HTMLElement | undefined } | undefined;

  private constructor(private readonly doc: Document) {
    doc.addEventListener(PAGE_REQUEST, (event) => {
      const { id, trigger } = (event as CustomEvent<PageRequestDetail>).detail;
      if (!this.pages.has(id)) return;
      event.preventDefault();
      this.open(id, trigger);
    });
    // Any link to a card page, in a card or in the prose around it, opens the card (FR-31).
    // Without JavaScript the same `#<id>` link jumps to the page's section.
    doc.addEventListener('click', (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey) {
        return;
      }
      const link = (event.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href^="#"]');
      const id = link ? targetOf(link) : undefined;
      if (id === undefined || !this.pages.has(id)) return;
      event.preventDefault();
      // From outside a card, focus returns to the link when the card closes.
      this.open(id, link && !this.parts?.dialog.contains(link) ? link : undefined);
    });
    // History is the source of truth (FR-32): every open card is one history entry, so the
    // browser's Back and Forward step through the stack.
    addEventListener('popstate', () => this.sync());
    // Printing shows every page as a section after the tree (FR-92). An open card's content is
    // set aside meanwhile, so each id exists once (A2-13); it comes back where it was.
    let aside:
      { readonly content: DocumentFragment; readonly scroll: number; readonly titleId: string } | undefined;
    addEventListener('beforeprint', () => {
      for (const { section, template } of this.held) {
        if (!section.hasChildNodes()) section.append(template.content.cloneNode(true));
      }
      const body = this.parts?.body;
      if (body?.hasChildNodes() && !aside) {
        const content = doc.createDocumentFragment();
        const scroll = body.scrollTop;
        content.append(...body.childNodes);
        // The title is the page's own heading, so it carries the page's title id.
        const title = this.parts?.head.querySelector('.dl-card-title');
        const titleId = title?.id ?? '';
        title?.removeAttribute('id');
        aside = { content, scroll, titleId };
      }
    });
    addEventListener('afterprint', () => {
      for (const { section } of this.held) section.replaceChildren();
      const body = this.parts?.body;
      if (body && aside) {
        body.replaceChildren(aside.content);
        body.scrollTop = aside.scroll;
        const title = this.parts?.head.querySelector('.dl-card-title');
        if (title && aside.titleId) title.id = aside.titleId;
      }
      aside = undefined;
    });
    // A `#page=` link opens its card once every page has been held (they are held as the
    // runtime starts, before this task runs).
    setTimeout(() => this.openFromLoad(), 0);
  }

  hold(template: HTMLTemplateElement, section: HTMLElement, id: string): void {
    this.held.push({ template, section });
    const themed = section.closest('.dl-theme');
    const theme = themed?.classList.contains('dl-theme-dark')
      ? 'dl-theme-dark'
      : themed?.classList.contains('dl-theme-light')
        ? 'dl-theme-light'
        : undefined;
    const blueprint = section.closest('.dl-style-blueprint') !== null;
    const register = (page: string, root: ParentNode): void => {
      this.pages.set(page, { id: page, root });
      if (theme) this.themes.set(page, theme);
      if (blueprint) this.blueprint.add(page);
    };
    register(id, template.content);
    for (const nested of template.content.querySelectorAll<HTMLElement>('dl-page[id]')) {
      const inner = nested.querySelector<HTMLElement>(':scope > section.dl-page');
      if (inner) register(nested.id, inner);
    }
  }

  has(id: string): boolean {
    return this.pages.has(id);
  }

  /**
   * Opens the card for page `id`, adding a history entry. With no card open, it becomes the
   * first card and focus returns to `trigger` when the stack closes; otherwise it goes on top of
   * the stack. A page already in the stack is reached by going back to it.
   */
  open(id: string, trigger: HTMLElement | undefined): void {
    if (!this.pages.has(id)) return;
    if (this.closing) {
      // History is still going back from the last close; a push now would cross it.
      this.pending = { id, trigger };
      return;
    }
    const at = this.stack.indexOf(id);
    if (at >= 0) {
      if (at < this.stack.length - 1) history.go(at + 1 - this.stack.length);
      return;
    }
    if (!this.isOpen()) this.trigger = trigger;
    history.pushState(history.state, '', pageHash(id));
    this.apply(id);
  }

  /** Shows the card below the top one (browser Back does the same). */
  back(): void {
    if (this.stack.length > 1) history.back();
  }

  /** Closes the whole stack, removing its history entries. */
  close(): void {
    const pushed = this.stack.length - (this.fromLoad ? 1 : 0);
    // Close at once; history catches up (its popstate is then ignored).
    this.closeNow(pushed === 0);
    if (pushed > 0) {
      this.closing = true;
      history.go(-pushed);
    }
  }

  private isOpen(): boolean {
    return this.parts?.dialog.open ?? false;
  }

  /** Makes the dialog match the URL, after Back, Forward or a typed `#page=` link. */
  private sync(): void {
    // A plain `#<id>` for a card page (typed, or followed from elsewhere) becomes its `#page=`.
    const plain = plainPage(location.hash, this.pages);
    if (plain !== undefined) history.replaceState(history.state, '', pageHash(plain));
    if (this.closing) {
      // Back past the stack. After a deep-link load this lands on the load entry, whose
      // `#page=` must go too.
      this.closing = false;
      if (pageFromHash(location.hash) !== undefined) {
        history.replaceState(history.state, '', location.pathname + location.search);
      }
      const pending = this.pending;
      this.pending = undefined;
      if (pending) this.open(pending.id, pending.trigger);
      return;
    }
    const id = pageFromHash(location.hash);
    if (id !== undefined && this.pages.has(id)) this.apply(id);
    else this.closeNow();
  }

  /**
   * Loaded with `#page=<id>`: the card opens over the page (FR-32). It adds no history entry:
   * browsers skip entries a page adds before any user interaction (D-070), so the load entry
   * itself is the card's, and closing the card removes its fragment instead.
   */
  private openFromLoad(): void {
    const plain = plainPage(location.hash, this.pages);
    if (plain !== undefined) history.replaceState(history.state, '', pageHash(plain));
    const id = pageFromHash(location.hash);
    if (id === undefined || !this.pages.has(id) || this.isOpen()) return;
    this.fromLoad = true;
    // Focus returns to the tree item for this page, if there is one.
    this.trigger = this.nodeFor(id);
    this.apply(id);
  }

  /**
   * The shown tree node or link that opens page `id`, if any: a tree chart keeps its nested list
   * hidden, so the first match in the document may not be the one on screen (WBS 5.4.3).
   */
  private nodeFor(id: string): HTMLElement | undefined {
    const all = [
      ...this.doc.querySelectorAll<HTMLElement>(
        `[data-dl-target="${CSS.escape(id)}"], a[href="#${CSS.escape(id)}"]`,
      ),
    ];
    return all.find((el) => el.checkVisibility()) ?? all[0];
  }

  /**
   * A shown node for page `id`, to return focus to (A4-01). A tree that has not started yet, or
   * a chart whose node is not in view, is asked to start and show it; failing that, the first
   * node or link for the page.
   */
  private reveal(id: string): HTMLElement | undefined {
    const shown = this.nodeFor(id);
    if (shown?.checkVisibility() && !shown.closest(UNSTARTED)) return shown;
    for (const host of this.doc.querySelectorAll<HTMLElement & Partial<Revealer>>('dl-tree')) {
      const node = host.reveal?.(id);
      if (node) return node;
    }
    return shown;
  }

  /** Shows page `id` as the top card: opening, stacking or going back as needed. */
  private apply(id: string): void {
    const { dialog } = this.build();
    if (!dialog.open) {
      this.stack = [id];
      this.show(id);
      dialog.style.removeProperty('--dl-drag');
      dialog.style.removeProperty('--dl-from');
      dialog.showModal();
      this.animateOpen(dialog);
      this.focusTitle();
      return;
    }
    const at = this.stack.indexOf(id);
    if (at < 0) {
      this.stack.push(id);
      this.show(id);
      this.focusTitle();
      return;
    }
    // Back: focus goes to the link that opened the card above.
    const from = this.stack[at + 1];
    this.stack.length = at + 1;
    this.show(id);
    const link = [...(this.parts?.body.querySelectorAll<HTMLAnchorElement>('a[href^="#"]') ?? [])].find(
      (a) => targetOf(a) === from,
    );
    if (link) link.focus();
    else this.focusTitle();
  }

  /** Closes the dialog; `clearFragment` removes a `#page=` the current entry still holds. */
  private closeNow(clearFragment = true): void {
    const parts = this.parts;
    this.stack = [];
    if (clearFragment && pageFromHash(location.hash) !== undefined) {
      history.replaceState(history.state, '', location.pathname + location.search);
    }
    this.fromLoad = false;
    if (!parts) return;
    if (parts.dialog.open) {
      // The CSS exit transition shrinks the card back towards the node (FR-30); the modal itself
      // closes at once, so focus returns straight away.
      const toward = this.offsetToTrigger(parts.dialog);
      if (toward) parts.dialog.style.setProperty('--dl-from', toward);
      else parts.dialog.style.removeProperty('--dl-from');
      parts.dialog.close();
    }
    parts.body.replaceChildren();
    parts.head.querySelector('.dl-card-title')?.remove();
    let trigger = this.trigger;
    this.trigger = undefined;
    // The node may have been rebuilt or hidden while the card was open, or belong to a tree that
    // has not started (a deep-link load): return focus to the one shown for the page (A4-01).
    const target =
      trigger?.dataset['dlTarget'] ??
      (trigger instanceof HTMLAnchorElement ? decodeFragment(trigger.hash.slice(1)) : undefined);
    const settled = trigger?.isConnected && trigger.checkVisibility() && !trigger.closest(UNSTARTED);
    if (target !== undefined && !settled) trigger = this.reveal(target);
    if (trigger?.isConnected) trigger.focus();
  }

  /** Fills the dialog with a fresh copy of page `id`. */
  private show(id: string): void {
    const source = this.pages.get(id);
    const parts = this.parts;
    if (!source || !parts) return;
    const { dialog, head, body, back } = parts;
    const theme = this.themes.get(id);
    dialog.classList.toggle('dl-theme-light', theme === 'dl-theme-light');
    dialog.classList.toggle('dl-theme-dark', theme === 'dl-theme-dark');
    dialog.classList.toggle('dl-style-blueprint', this.blueprint.has(id));
    // Copy inside the inert document; the copy is adopted (and upgraded) when it is inserted.
    const inert = (source.root as Node).ownerDocument ?? this.doc;
    const content = inert.createDocumentFragment();
    for (const node of source.root.childNodes) content.append(node.cloneNode(true));
    for (const nested of [...content.querySelectorAll<HTMLElement>('dl-page[id]')]) {
      if (content.contains(nested)) nested.replaceWith(this.subpageLink(nested));
    }
    const title =
      content.querySelector<HTMLElement>(`[id="${CSS.escape(`${id}-title`)}"]`) ??
      this.doc.createElement('h2');
    title.classList.add('dl-card-title');
    title.tabIndex = -1;
    head.querySelector('.dl-card-title')?.remove();
    back.after(title);
    if (title.id) {
      dialog.setAttribute('aria-labelledby', title.id);
      body.setAttribute('aria-labelledby', title.id);
    }
    body.replaceChildren(content);
    body.scrollTop = 0;
    watchTables(body);
    // Prose stays at 72ch; a card with a diagram or table may widen to fit it (FR-34).
    dialog.classList.toggle('dl-card-wide', body.querySelector('dl-diagram, dl-animation, table') !== null);
    const below = this.stack.at(-2);
    back.hidden = below === undefined;
    back.setAttribute('aria-label', below === undefined ? 'Back' : `Back to ${this.titleOf(below)}`);
  }

  /** The card's open and close duration: `--dl-dur-card`, which is 0 under reduced motion. */
  private motion(dialog: HTMLElement): { ms: number; easing: string } {
    const style = getComputedStyle(dialog);
    const raw = style.getPropertyValue('--dl-dur-card').trim();
    const ms = raw.endsWith('ms') ? Number.parseFloat(raw) : Number.parseFloat(raw) * 1000;
    const easing = style.getPropertyValue('--dl-ease-out').trim() || 'ease-out';
    return { ms: Number.isFinite(ms) ? ms : 0, easing };
  }

  /**
   * The transform that puts the card over the node that opened it (FLIP), or undefined when
   * there is no visible node. The sheet slides from the bottom instead.
   */
  private offsetToTrigger(dialog: HTMLElement): string | undefined {
    if (isSheet()) return undefined;
    const from = this.trigger?.isConnected ? this.trigger.getBoundingClientRect() : undefined;
    const to = dialog.getBoundingClientRect();
    if (!from || from.width === 0 || to.width === 0 || to.height === 0) return undefined;
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.height / 2);
    const sx = Math.max(0.05, from.width / to.width);
    const sy = Math.max(0.05, from.height / to.height);
    return `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
  }

  /** Grows the card from the node that opened it, or slides the sheet up (FR-30). */
  private animateOpen(dialog: HTMLDialogElement): void {
    const { ms, easing } = this.motion(dialog);
    if (ms <= 0 || typeof dialog.animate !== 'function') return;
    const from = isSheet() ? 'translateY(100%)' : (this.offsetToTrigger(dialog) ?? 'scale(0.96)');
    const to = isSheet() ? 'translateY(0)' : 'none';
    dialog.animate(
      [
        { opacity: isSheet() ? 1 : 0, transform: from },
        { opacity: 1, transform: to },
      ],
      { duration: ms, easing },
    );
  }

  private focusTitle(): void {
    this.parts?.head.querySelector<HTMLElement>('.dl-card-title')?.focus();
  }

  private titleOf(id: string): string {
    const source = this.pages.get(id);
    const heading = source?.root.querySelector(`[id="${CSS.escape(`${id}-title`)}"]`);
    return (heading?.textContent ?? '').trim() || 'previous page';
  }

  /** The link that stands for a nested page inside its parent's card. */
  private subpageLink(nested: HTMLElement): HTMLElement {
    const doc = this.doc;
    const p = doc.createElement('p');
    p.className = 'dl-subpage';
    const a = doc.createElement('a');
    a.href = pageHash(nested.id);
    a.className = 'dl-subpage-link';
    a.setAttribute('aria-haspopup', 'dialog');
    a.append(this.titleOf(nested.id), icon(doc, CARD_ICON, 'dl-icon dl-card-icon'));
    p.append(a);
    return p;
  }

  /**
   * Swipe down on the sheet's header to dismiss it (FR-33, a Should). The sheet follows the
   * pointer through the `--dl-drag` custom property (CSSOM, allowed under a strict CSP) and
   * closes past a quarter of its height; otherwise it springs back. Buttons keep their clicks.
   */
  private swipeToClose(dialog: HTMLDialogElement, head: HTMLElement): void {
    let start: { id: number; y: number } | undefined;
    let dy = 0;
    const end = (): void => {
      if (!start) return;
      const far = dy > Math.min(160, dialog.getBoundingClientRect().height / 4);
      start = undefined;
      dialog.classList.remove('dl-dragging');
      // Dismissed: the sheet slides on down from where it was let go.
      if (far) this.close();
      else dialog.style.removeProperty('--dl-drag');
    };
    head.addEventListener('pointerdown', (event) => {
      if (!isSheet() || event.button !== 0 || (event.target as Element).closest('button')) return;
      // No text selection: a later press on selected text would start a native drag, which
      // swallows the pointer events (WebKit, found in CI).
      event.preventDefault();
      start = { id: event.pointerId, y: event.clientY };
      dy = 0;
      head.setPointerCapture(event.pointerId);
    });
    head.addEventListener('pointermove', (event) => {
      if (start?.id !== event.pointerId) return;
      dy = Math.max(0, event.clientY - start.y);
      dialog.classList.add('dl-dragging');
      dialog.style.setProperty('--dl-drag', `${dy}px`);
    });
    head.addEventListener('pointerup', end);
    head.addEventListener('pointercancel', () => {
      dy = 0;
      end();
    });
  }

  private build(): Parts {
    if (this.parts) return this.parts;
    const doc = this.doc;
    const dialog = doc.createElement('dialog');
    dialog.className = 'dl-card';
    const head = doc.createElement('div');
    head.className = 'dl-card-head';
    const back = button(doc, 'dl-card-back', 'Back', BACK_ICON);
    back.hidden = true;
    back.addEventListener('click', () => this.back());
    const close = button(doc, 'dl-card-close', 'Close', CLOSE_ICON);
    close.addEventListener('click', () => this.close());
    // Below 640 px the card is a bottom sheet (FR-33): a grab handle shows it can be swiped down.
    const handle = doc.createElement('span');
    handle.className = 'dl-card-handle';
    handle.setAttribute('aria-hidden', 'true');
    head.append(handle, back, close);
    this.swipeToClose(dialog, head);
    const body = doc.createElement('div');
    body.className = 'dl-card-body dl-document';
    // The body scrolls, so keyboard users must be able to focus it (WCAG 2.1.1); as a named
    // region it is announced as the card's content.
    body.tabIndex = 0;
    body.setAttribute('role', 'region');
    dialog.append(head, body);

    // Esc: close ourselves, so focus goes back to the tree item.
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      this.close();
    });
    // A click on the backdrop closes it: one that both starts and ends outside the card box.
    // A text selection dragged out of the card ends there too, but started inside (A2-01).
    let downOutside = false;
    dialog.addEventListener('pointerdown', (event) => {
      downOutside = event.target === dialog && outside(dialog, event);
    });
    dialog.addEventListener('click', (event) => {
      const backdrop = downOutside && event.target === dialog && outside(dialog, event);
      downOutside = false;
      if (backdrop) this.close();
    });
    // The browser may close a modal by itself (Chromium does on a second Esc in a row, without
    // sending `cancel`): keep the stack and history in step.
    // The event comes later than the close it reports: if the card was opened again since, it
    // is stale (found in testing, Esc then Enter).
    dialog.addEventListener('close', () => {
      if (!dialog.open && this.stack.length > 0) this.close();
    });
    // Keep Tab inside the card (FR-30). The card moves focus itself, in document order, so it
    // never escapes (WebKit's Option+Tab did) and links are reachable in every engine.
    dialog.addEventListener('keydown', (event) => {
      if (event.key !== 'Tab' || event.ctrlKey || event.metaKey) return;
      // A control taken out of the tab order (a tree chart's roving tab stop) is skipped (A4-03).
      const items = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (el) => el.tabIndex >= 0 && el.getClientRects().length > 0 && !el.closest('[inert], [hidden]'),
      );
      if (items.length === 0) return;
      event.preventDefault();
      const forward = !event.shiftKey;
      const active = doc.activeElement;
      let at = active instanceof HTMLElement ? items.indexOf(active) : -1;
      if (at < 0 && active && dialog.contains(active)) {
        // Focus is on something outside the tab order, such as the title: step from there.
        const after = items.findIndex(
          (el) => (active.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
        );
        at = forward ? (after < 0 ? items.length : after) - 1 : after < 0 ? items.length : after;
      }
      const next = forward ? (at + 1) % items.length : (at - 1 + items.length) % items.length;
      items[at < 0 && !forward ? items.length - 1 : next]?.focus();
    });
    doc.body.append(dialog);
    this.parts = { dialog, head, body, back };
    return this.parts;
  }
}

/** The URL fragment that opens page `id` as a card (FR-32). */
function pageHash(id: string): string {
  return `#page=${encodeURIComponent(id)}`;
}

/** The page id in a `#page=<id>` fragment, if it is one. */
function pageFromHash(hash: string): string | undefined {
  if (!hash.startsWith('#page=')) return undefined;
  try {
    return decodeFragment(hash.slice('#page='.length));
  } catch {
    return undefined;
  }
}

/** The card page a plain `#<id>` fragment names, if it names one. */
function plainPage(hash: string, pages: ReadonlyMap<string, unknown>): string | undefined {
  if (hash.length < 2 || pageFromHash(hash) !== undefined) return undefined;
  let id: string;
  try {
    id = decodeFragment(hash.slice(1));
  } catch {
    return undefined;
  }
  return pages.has(id) ? id : undefined;
}

/** True when the pointer is outside the element's box (on a modal dialog: on its backdrop). */
function outside(el: Element, event: MouseEvent): boolean {
  const r = el.getBoundingClientRect();
  return (
    event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom
  );
}

/** The page a link points at: `#page=<id>` or a plain `#<id>`. */
function targetOf(link: HTMLAnchorElement): string {
  const page = pageFromHash(link.hash);
  if (page !== undefined) return page;
  try {
    return decodeFragment(link.hash.slice(1));
  } catch {
    return '';
  }
}

function button(doc: Document, cls: string, label: string, d: string): HTMLButtonElement {
  const b = doc.createElement('button');
  b.type = 'button';
  b.className = `dl-btn ${cls}`;
  b.setAttribute('aria-label', label);
  b.append(icon(doc, d, 'dl-icon'));
  return b;
}

/** True when `id` is a card page (top-level or nested). */
export function isCardPage(id: string): boolean {
  return CardManager.existing()?.has(id) ?? false;
}

/** Copies a top-level card page's content into an inert template and registers it (FR-35). */
export function holdCardPage(host: HTMLElement): void {
  const section = host.querySelector<HTMLElement>(':scope > section.dl-page');
  if (!section || !host.id) return;
  const template = host.ownerDocument.createElement('template');
  // Copy into the template's own inert document, then drop the originals. Adopting elements
  // that are already custom elements into that document crashes WebKit; importNode makes
  // plain, inert copies instead (D-067).
  const inert = template.content.ownerDocument;
  for (const node of section.childNodes) template.content.append(inert.importNode(node, true));
  section.replaceChildren();
  host.append(template);
  CardManager.for(host.ownerDocument).hold(template, section, host.id);
  // Only now is the section hidden: if holding failed, the page still shows inline (A2-03).
  host.setAttribute('data-dl-held', '');
}
