/**
 * Interactive tree (WBS 3.2.1–3.2.3): FR-21 linked nodes, FR-22 collapse, FR-23 the WAI-ARIA
 * tree view pattern (https://www.w3.org/WAI/ARIA/apg/patterns/treeview/).
 *
 * Upgrades the static nested list in place (D-066):
 * - the top list is `role="tree"`; each list item is `role="none"`, and its **row** (`.dl-node`)
 *   is the `treeitem`, so an item's name is exactly its visible label (WCAG 2.5.3), never its
 *   children's text. A nested list is a `group`, owned by its row (`aria-owns`); level, set size
 *   and position are given explicitly;
 * - one tab stop (roving tabindex); arrows move, expand and collapse; Home and End jump;
 *   typing characters moves to the next item that starts with them;
 * - a linked item opens its page on click, Enter or Space by sending a cancellable
 *   `dl-page-request`; if nothing cancels it, the page's section is shown (in-page jump);
 * - items with children start expanded to the `open=` depth (FR-22) and toggle on click or
 *   with the arrow keys. Collapsed groups use the `hidden` attribute.
 *
 * No HTML strings and no inline styles (D-041): elements are created through the DOM.
 */

export const PAGE_REQUEST = 'dl-page-request';

export interface PageRequestDetail {
  /** The page's id (the anchor's target, without `#`). */
  readonly id: string;
  /** The tree item that asked, so focus can return to it. */
  readonly trigger: HTMLElement;
}

const SVG = 'http://www.w3.org/2000/svg';
const CHEVRON = 'M9 7l5 5-5 5z';
const ITEM = '[role="treeitem"]';

export class TreeController {
  /** Rows, in document order. */
  private readonly items: HTMLElement[] = [];
  private readonly pageOf = new Map<HTMLElement, string>();
  private readonly groupOfRow = new Map<HTMLElement, HTMLUListElement>();
  private readonly parentOf = new Map<HTMLElement, HTMLElement>();
  private active: HTMLElement | undefined;
  private typed = '';
  private typedAt = 0;

  constructor(
    private readonly host: HTMLElement,
    private readonly tree: HTMLUListElement,
  ) {}

  /** Builds the tree semantics. `open` is the `data-open` value: `all` or a whole number. */
  start(open: string): void {
    const depthLimit = open === 'all' ? Infinity : Math.max(1, Number.parseInt(open, 10) || 2);
    this.tree.setAttribute('role', 'tree');
    const rootLabel = this.tree.querySelector(':scope > li > .dl-node .dl-label')?.textContent;
    if (rootLabel) this.tree.setAttribute('aria-label', rootLabel);

    const visit = (list: HTMLUListElement, level: number, parent: HTMLElement | undefined): void => {
      const lis = [...list.children].filter((c): c is HTMLLIElement => c instanceof HTMLLIElement);
      lis.forEach((li, index) => {
        li.setAttribute('role', 'none');
        const row = li.querySelector<HTMLElement>(':scope > .dl-node');
        if (!row) return;
        this.setUpRow(row, li, level, index + 1, lis.length, depthLimit);
        if (parent) this.parentOf.set(row, parent);
        const group = this.groupOfRow.get(row);
        if (group) visit(group, level + 1, row);
      });
    };
    visit(this.tree, 1, undefined);

    this.active = this.items[0];
    this.active?.setAttribute('tabindex', '0');
    this.tree.addEventListener('keydown', (e) => this.onKey(e));
    this.tree.addEventListener('click', (e) => this.onClick(e));
    this.tree.addEventListener('focusin', (e) => {
      const row = (e.target as Element).closest<HTMLElement>(ITEM);
      if (row && this.items.includes(row)) this.setActive(row, false);
    });
  }

  private setUpRow(
    row: HTMLElement,
    li: HTMLLIElement,
    level: number,
    position: number,
    size: number,
    depthLimit: number,
  ): void {
    this.items.push(row);
    row.setAttribute('role', 'treeitem');
    row.setAttribute('tabindex', '-1');
    row.setAttribute('aria-level', String(level));
    row.setAttribute('aria-posinset', String(position));
    row.setAttribute('aria-setsize', String(size));
    // A linked node: the anchor stops being a link (the tree item is the control) but keeps
    // its target, and is marked as opening a page.
    if (row instanceof HTMLAnchorElement) {
      const id = decodeURIComponent(row.hash.slice(1));
      this.pageOf.set(row, id);
      row.removeAttribute('href');
      row.dataset['dlTarget'] = id;
      row.classList.add('dl-has-page');
      // Card pages open as a dialog (WBS 3.3.1); other targets are in-page sections.
      if (row.ownerDocument.getElementById(id)?.localName === 'dl-page') {
        row.setAttribute('aria-haspopup', 'dialog');
      }
    }
    const group = li.querySelector<HTMLUListElement>(':scope > ul');
    if (group) {
      this.groupOfRow.set(row, group);
      group.setAttribute('role', 'group');
      group.id ||= `${li.id || `dl-tree-item-${this.items.length}`}-group`;
      row.setAttribute('aria-owns', group.id);
      row.prepend(chevron());
      this.setExpanded(row, level - 1 < depthLimit);
    }
  }

  private isExpanded(row: HTMLElement): boolean {
    return row.getAttribute('aria-expanded') === 'true';
  }

  private setExpanded(row: HTMLElement, expanded: boolean): void {
    const group = this.groupOfRow.get(row);
    if (!group) return;
    row.setAttribute('aria-expanded', String(expanded));
    group.hidden = !expanded;
    // Focus must never stay inside a collapsed group.
    if (!expanded && this.active && group.contains(this.active)) this.setActive(row, true);
  }

  /** Rows the user can currently see, in document order. */
  private visible(): HTMLElement[] {
    return this.items.filter((row) => !row.closest('ul[hidden]'));
  }

  private setActive(row: HTMLElement, focus: boolean): void {
    if (this.active !== row) {
      this.active?.setAttribute('tabindex', '-1');
      row.setAttribute('tabindex', '0');
      this.active = row;
    }
    if (focus) row.focus();
  }

  private activate(row: HTMLElement): void {
    const id = this.pageOf.get(row);
    if (id === undefined) {
      if (this.groupOfRow.has(row)) this.setExpanded(row, !this.isExpanded(row));
      return;
    }
    const request = new CustomEvent<PageRequestDetail>(PAGE_REQUEST, {
      bubbles: true,
      cancelable: true,
      detail: { id, trigger: row },
    });
    // No card took it: show the page's section, as the anchor did without JavaScript.
    if (this.host.dispatchEvent(request)) location.hash = id;
  }

  private onClick(event: MouseEvent): void {
    const target = event.target as Element;
    const row = target.closest<HTMLElement>(ITEM);
    if (!row || !this.items.includes(row)) return;
    this.setActive(row, true);
    if (this.pageOf.has(row) && !target.closest('.dl-disclosure')) this.activate(row);
    else if (this.groupOfRow.has(row)) this.setExpanded(row, !this.isExpanded(row));
  }

  private onKey(event: KeyboardEvent): void {
    const row = this.active;
    if (!row || event.altKey || event.ctrlKey || event.metaKey) return;
    const visible = this.visible();
    const at = visible.indexOf(row);
    const move = (to: HTMLElement | undefined): void => {
      if (to) this.setActive(to, true);
    };
    switch (event.key) {
      case 'ArrowDown':
        move(visible[at + 1]);
        break;
      case 'ArrowUp':
        move(visible[at - 1]);
        break;
      case 'Home':
        move(visible[0]);
        break;
      case 'End':
        move(visible.at(-1));
        break;
      case 'ArrowRight':
        if (this.groupOfRow.has(row)) {
          if (!this.isExpanded(row)) this.setExpanded(row, true);
          else move(visible[at + 1]);
        }
        break;
      case 'ArrowLeft':
        if (this.groupOfRow.has(row) && this.isExpanded(row)) this.setExpanded(row, false);
        else move(this.parentOf.get(row));
        break;
      case 'Enter':
      case ' ':
        this.activate(row);
        break;
      default:
        if (event.key.length === 1 && /\S/.test(event.key)) {
          this.typeahead(event.key, visible, at);
          break;
        }
        return;
    }
    event.preventDefault();
  }

  /** Moves to the next visible row whose label starts with the typed characters. */
  private typeahead(key: string, visible: HTMLElement[], at: number): void {
    const now = Date.now();
    this.typed = now - this.typedAt > 500 ? key.toLowerCase() : this.typed + key.toLowerCase();
    this.typedAt = now;
    // Pressing one letter repeatedly cycles through the items that start with it.
    const repeated = [...this.typed].every((c) => c === this.typed[0]);
    if (repeated) this.typed = this.typed[0] ?? '';
    const start = this.typed.length === 1 ? at + 1 : at;
    for (let k = 0; k < visible.length; k++) {
      const row = visible[(start + k) % visible.length] as HTMLElement;
      if ((row.textContent ?? '').trim().toLowerCase().startsWith(this.typed)) {
        this.setActive(row, true);
        return;
      }
    }
  }
}

function chevron(): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'dl-icon dl-disclosure');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', CHEVRON);
  svg.append(path);
  return svg;
}
