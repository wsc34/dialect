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
import { PAGE_REQUEST, type PageRequestDetail } from './events.js';

const SVG = 'http://www.w3.org/2000/svg';
const CLOSE_ICON =
  'M6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12 19 6.4 17.6 5 12 10.6z';
const BACK_ICON = 'M20 11H7.8l5.6-5.6L12 4l-8 8 8 8 1.4-1.4L7.8 13H20z';
const CARD_ICON = 'M4 6h11v12H4zM17 8h3v12H9v-2h11z';
const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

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

export class CardManager {
  private static instance: CardManager | undefined;

  static for(doc: Document): CardManager {
    CardManager.instance ??= new CardManager(doc);
    return CardManager.instance;
  }

  static existing(): CardManager | undefined {
    return CardManager.instance;
  }

  private readonly pages = new Map<string, CardSource>();
  private readonly held: HeldSection[] = [];
  private parts: Parts | undefined;
  /** Page ids, bottom card first. */
  private stack: string[] = [];
  private trigger: HTMLElement | undefined;

  private constructor(private readonly doc: Document) {
    doc.addEventListener(PAGE_REQUEST, (event) => {
      const { id, trigger } = (event as CustomEvent<PageRequestDetail>).detail;
      if (!this.pages.has(id)) return;
      event.preventDefault();
      this.open(id, trigger);
    });
    // Printing shows every page as a section after the tree (FR-92).
    addEventListener('beforeprint', () => {
      for (const { section, template } of this.held) {
        if (!section.hasChildNodes()) section.append(template.content.cloneNode(true));
      }
    });
    addEventListener('afterprint', () => {
      for (const { section } of this.held) section.replaceChildren();
    });
  }

  hold(template: HTMLTemplateElement, section: HTMLElement, id: string): void {
    this.held.push({ template, section });
    this.pages.set(id, { id, root: template.content });
    for (const nested of template.content.querySelectorAll<HTMLElement>('dl-page[id]')) {
      const inner = nested.querySelector<HTMLElement>(':scope > section.dl-page');
      if (inner) this.pages.set(nested.id, { id: nested.id, root: inner });
    }
  }

  has(id: string): boolean {
    return this.pages.has(id);
  }

  /** The ids of the open cards, bottom first (empty when closed). */
  openStack(): readonly string[] {
    return this.stack;
  }

  /**
   * Opens the card for page `id`. With no card open, it becomes the first card and focus returns
   * to `trigger` when the stack closes; otherwise it goes on top of the stack (or, if it is
   * already in the stack, the cards above it are dropped).
   */
  open(id: string, trigger: HTMLElement | undefined): void {
    if (!this.pages.has(id)) return;
    const { dialog } = this.build();
    if (!dialog.open) {
      this.stack = [id];
      this.trigger = trigger;
      this.show(id);
      dialog.showModal();
    } else {
      const at = this.stack.indexOf(id);
      if (at >= 0) this.stack.length = at + 1;
      else this.stack.push(id);
      this.show(id);
    }
    this.focusTitle();
  }

  /** Shows the card below the top one; focus goes to the link that opened the top one. */
  back(): void {
    if (this.stack.length < 2) return;
    const from = this.stack.pop() as string;
    this.show(this.stack.at(-1) as string);
    const link = [...(this.parts?.body.querySelectorAll<HTMLAnchorElement>('a[href^="#"]') ?? [])].find(
      (a) => targetOf(a) === from,
    );
    if (link) link.focus();
    else this.focusTitle();
  }

  /** Closes the whole stack. */
  close(): void {
    const parts = this.parts;
    if (!parts?.dialog.open) return;
    parts.dialog.close();
    parts.body.replaceChildren();
    parts.head.querySelector('.dl-card-title')?.remove();
    this.stack = [];
    const trigger = this.trigger;
    this.trigger = undefined;
    if (trigger?.isConnected) trigger.focus();
  }

  /** Fills the dialog with a fresh copy of page `id`. */
  private show(id: string): void {
    const source = this.pages.get(id);
    const parts = this.parts;
    if (!source || !parts) return;
    const { dialog, head, body, back } = parts;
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
    const below = this.stack.at(-2);
    back.hidden = below === undefined;
    back.setAttribute('aria-label', below === undefined ? 'Back' : `Back to ${this.titleOf(below)}`);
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
    a.href = `#${nested.id}`;
    a.className = 'dl-subpage-link';
    a.setAttribute('aria-haspopup', 'dialog');
    a.append(this.titleOf(nested.id), icon(doc, CARD_ICON, 'dl-icon dl-card-icon'));
    p.append(a);
    return p;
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
    head.append(back, close);
    const body = doc.createElement('div');
    body.className = 'dl-card-body dl-document';
    // The body scrolls, so keyboard users must be able to focus it (WCAG 2.1.1); as a named
    // region it is announced as the card's content.
    body.tabIndex = 0;
    body.setAttribute('role', 'region');
    // A link to a card page opens that page on top (FR-31).
    body.addEventListener('click', (event) => {
      const link = (event.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
      const id = link ? targetOf(link) : undefined;
      if (id === undefined || !this.pages.has(id)) return;
      event.preventDefault();
      this.open(id, undefined);
    });
    dialog.append(head, body);

    // Esc: close ourselves, so focus goes back to the tree item.
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      this.close();
    });
    // A click on the backdrop (the dialog element itself, outside the card box) closes it.
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) this.close();
    });
    // Keep Tab inside the card (FR-30). The card moves focus itself, in document order, so it
    // never escapes (WebKit's Option+Tab did) and links are reachable in every engine.
    dialog.addEventListener('keydown', (event) => {
      if (event.key !== 'Tab' || event.ctrlKey || event.metaKey) return;
      const items = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (el) => el.getClientRects().length > 0 && !el.closest('[inert], [hidden]'),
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

function targetOf(link: HTMLAnchorElement): string {
  return decodeURIComponent(link.hash.slice(1));
}

function button(doc: Document, cls: string, label: string, d: string): HTMLButtonElement {
  const b = doc.createElement('button');
  b.type = 'button';
  b.className = `dl-btn ${cls}`;
  b.setAttribute('aria-label', label);
  b.append(icon(doc, d, 'dl-icon'));
  return b;
}

function icon(doc: Document, d: string, cls: string): SVGSVGElement {
  const svg = doc.createElementNS(SVG, 'svg');
  svg.setAttribute('class', cls);
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = doc.createElementNS(SVG, 'path');
  path.setAttribute('d', d);
  path.setAttribute('fill-rule', 'evenodd');
  svg.append(path);
  return svg;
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
}
