/**
 * Page cards (WBS 3.3.1): FR-30 (modal card, focus to the title, trapped, Esc or Close, focus
 * returns) and FR-35 (content built lazily on first open).
 *
 * - Each card page (`<dl-page>`) moves its section's content into an inert `<template>` as soon
 *   as the runtime starts, so before any open the document holds no built card content (FR-35).
 *   The empty section stays: printing (FR-92) puts the content back for the printout only.
 * - One `CardManager` per document answers `dl-page-request` events for card pages: it cancels
 *   the request (so the tree's in-page jump does not happen) and opens a native `<dialog>`
 *   (D-018) holding a fresh copy of the template.
 *
 * No HTML strings and no inline styles (D-041): elements are created through the DOM.
 */
import { PAGE_REQUEST, type PageRequestDetail } from './tree.js';

const SVG = 'http://www.w3.org/2000/svg';
const CLOSE_ICON =
  'M6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12 19 6.4 17.6 5 12 10.6z';
const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

/** A card page's content, held until it is opened. */
export interface CardSource {
  readonly id: string;
  readonly template: HTMLTemplateElement;
  readonly section: HTMLElement;
}

export class CardManager {
  private static instance: CardManager | undefined;

  static for(doc: Document): CardManager {
    CardManager.instance ??= new CardManager(doc);
    return CardManager.instance;
  }

  private readonly pages = new Map<string, CardSource>();
  private dialog: HTMLDialogElement | undefined;
  private head: HTMLElement | undefined;
  private body: HTMLElement | undefined;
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
      for (const page of this.pages.values()) {
        if (!page.section.hasChildNodes()) page.section.append(page.template.content.cloneNode(true));
      }
    });
    addEventListener('afterprint', () => {
      for (const page of this.pages.values()) page.section.replaceChildren();
    });
  }

  register(page: CardSource): void {
    this.pages.set(page.id, page);
  }

  has(id: string): boolean {
    return this.pages.has(id);
  }

  isOpen(): boolean {
    return this.dialog?.open ?? false;
  }

  /** Opens the card for page `id`; focus returns to `trigger` when it closes. */
  open(id: string, trigger: HTMLElement | undefined): void {
    const page = this.pages.get(id);
    if (!page) return;
    const { dialog, head, body } = this.build();
    const content = page.template.content.cloneNode(true) as DocumentFragment;
    const title =
      content.querySelector<HTMLElement>(`[id="${CSS.escape(`${id}-title`)}"]`) ??
      this.doc.createElement('h2');
    title.classList.add('dl-card-title');
    title.tabIndex = -1;
    head.querySelector('.dl-card-title')?.remove();
    head.prepend(title);
    if (title.id) {
      dialog.setAttribute('aria-labelledby', title.id);
      body.setAttribute('aria-labelledby', title.id);
    }
    body.replaceChildren(content);
    body.scrollTop = 0;
    if (!dialog.open) {
      this.trigger = trigger;
      dialog.showModal();
    }
    title.focus();
  }

  close(): void {
    const dialog = this.dialog;
    if (!dialog?.open) return;
    dialog.close();
    this.body?.replaceChildren();
    this.head?.querySelector('.dl-card-title')?.remove();
    const trigger = this.trigger;
    this.trigger = undefined;
    if (trigger?.isConnected) trigger.focus();
  }

  private build(): { dialog: HTMLDialogElement; head: HTMLElement; body: HTMLElement } {
    if (this.dialog && this.head && this.body)
      return { dialog: this.dialog, head: this.head, body: this.body };
    const doc = this.doc;
    const dialog = doc.createElement('dialog');
    dialog.className = 'dl-card';
    const head = doc.createElement('div');
    head.className = 'dl-card-head';
    const close = doc.createElement('button');
    close.type = 'button';
    close.className = 'dl-btn dl-card-close';
    close.setAttribute('aria-label', 'Close');
    close.append(icon(doc, CLOSE_ICON));
    close.addEventListener('click', () => this.close());
    head.append(close);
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
    // A click on the backdrop (the dialog element itself, outside the card box) closes it.
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) this.close();
    });
    // Keep Tab inside the card (FR-30), including in browsers that let it reach their own UI.
    dialog.addEventListener('keydown', (event) => {
      if (event.key !== 'Tab') return;
      const items = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (el) => el.getClientRects().length > 0 && !el.closest('[inert], [hidden]'),
      );
      const first = items[0];
      const last = items.at(-1);
      if (!first || !last) return;
      const active = doc.activeElement;
      if (
        event.shiftKey &&
        (active === first || !dialog.contains(active) || active === dialog.querySelector('.dl-card-title'))
      ) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    });
    doc.body.append(dialog);
    this.dialog = dialog;
    this.head = head;
    this.body = body;
    return { dialog, head, body };
  }
}

function icon(doc: Document, d: string): SVGSVGElement {
  const svg = doc.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'dl-icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = doc.createElementNS(SVG, 'path');
  path.setAttribute('d', d);
  svg.append(path);
  return svg;
}

/** Moves a card page's content into an inert template and registers it (FR-35). */
export function holdCardPage(host: HTMLElement): void {
  const section = host.querySelector<HTMLElement>(':scope > section.dl-page');
  if (!section || !host.id) return;
  const template = host.ownerDocument.createElement('template');
  // Copy into the template's own inert document, then drop the originals. Adopting elements
  // that are already custom elements into that document crashes WebKit, and importNode creates
  // plain, inert copies instead.
  const inert = template.content.ownerDocument;
  for (const node of section.childNodes) template.content.append(inert.importNode(node, true));
  section.replaceChildren();
  host.append(template);
  CardManager.for(host.ownerDocument).register({ id: host.id, template, section });
}
