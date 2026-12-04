/**
 * Tree chart view (WBS 5.4.3, FR-25, D-069, D-092): the default way a tree is shown with
 * JavaScript. One node is in focus, with its parent above and its children below, hanging from a
 * shared rail; a breadcrumb trail of its ancestors sits above. The static nested list stays in the
 * page (hidden while the chart is shown) as the no-JS and print form (FR-93).
 *
 * - **Nodes** are HTML buttons laid out with CSS, so titles wrap and, in a narrow box, the
 *   children stack in a column. The lines are drawn after layout in an SVG behind them, in the
 *   diagrams' line style.
 * - **Clicking** a child that has children, or the parent, moves the focus there (the clicked
 *   node glides into place; instantly under reduced motion). Clicking the focused node, or a
 *   leaf, opens its page if it has one, so a node with both children and a page is focused
 *   first and opens on the second click.
 * - **Keyboard**: one tab stop for the shown nodes (roving tabindex); arrow keys move among
 *   them, Home and End jump, typing a label's first letters moves to it; Enter or Space
 *   activates. The breadcrumb's buttons are ordinary tab stops.
 * - **Announcements**: each change of focus is read out from a live region.
 *
 * No HTML strings and no inline styles (D-041): elements are created through the DOM, and
 * motion uses the Web Animations API.
 */

import { isCardPage } from './cards.js';
import { PAGE_REQUEST, type PageRequestDetail } from './events.js';
import { decodeFragment } from './hash.js';
import { Typeahead } from './typeahead.js';

const SVG = 'http://www.w3.org/2000/svg';
/** Gap between a row of children and the rail above it (half the CSS row gap). */
const RAIL = 16;
/** Where the spine runs when children wrap: this far left of the leftmost child. */
const SPINE = 12;
const GLIDE_MS = 260;

interface ChartNode {
  readonly label: Element;
  readonly text: string;
  readonly page: string | undefined;
  readonly children: ChartNode[];
  readonly parent: ChartNode | undefined;
}

type Role = 'parent' | 'current' | 'child';

export class ChartController {
  private readonly root: ChartNode;
  private focus: ChartNode;
  private readonly chart = document.createElement('div');
  private readonly trail = document.createElement('nav');
  private readonly view = document.createElement('div');
  private readonly lines = document.createElementNS(SVG, 'svg');
  private readonly status = document.createElement('p');
  /** The shown nodes that are controls, in order: parent, current, children. */
  private controls: HTMLButtonElement[] = [];
  private readonly nodeOf = new Map<Element, ChartNode>();
  private active = 0;

  constructor(
    private readonly host: HTMLElement,
    list: HTMLUListElement,
    private readonly typeahead = new Typeahead(),
  ) {
    const top = list.querySelector<HTMLLIElement>(':scope > li');
    this.root = top
      ? read(top, undefined)
      : { label: document.createElement('span'), text: '', page: undefined, children: [], parent: undefined };
    this.focus = this.root;
  }

  start(): void {
    this.chart.className = 'dl-chart';
    this.trail.className = 'dl-chart-trail';
    this.trail.setAttribute('aria-label', `Path in ${this.root.text}`);
    this.view.className = 'dl-chart-view';
    this.view.setAttribute('role', 'group');
    this.view.setAttribute('aria-label', this.root.text);
    this.lines.setAttribute('class', 'dl-chart-lines');
    this.lines.setAttribute('aria-hidden', 'true');
    this.lines.setAttribute('focusable', 'false');
    this.status.className = 'dl-chart-status';
    this.status.setAttribute('role', 'status');
    this.chart.append(this.trail, this.view, this.status);
    this.host.append(this.chart);

    this.view.addEventListener('click', (e) => {
      const button = (e.target as Element).closest<HTMLButtonElement>('button.dl-chart-node');
      if (button) this.activate(button);
    });
    this.view.addEventListener('keydown', (e) => this.onKey(e));
    this.view.addEventListener('focusin', (e) => {
      const i = this.controls.indexOf(e.target as HTMLButtonElement);
      if (i >= 0) this.rove(i, false);
    });
    this.trail.addEventListener('click', (e) => {
      const button = (e.target as Element).closest('button');
      const node = button && this.nodeOf.get(button);
      if (node) this.show(node, undefined, true);
    });
    new ResizeObserver(() => this.draw()).observe(this.view);
    this.show(this.root, undefined, false);
  }

  /**
   * Shows the node that opens page `id` (A4-01): the node itself in focus if it has children,
   * otherwise its parent, so the node is a shown child. Returns its button, if any.
   */
  reveal(id: string): HTMLElement | undefined {
    const find = (n: ChartNode): ChartNode | undefined =>
      n.page === id ? n : n.children.map(find).find((m) => m !== undefined);
    const node = find(this.root);
    if (!node) return undefined;
    const at = node.children.length > 0 ? node : (node.parent ?? node);
    if (at !== this.focus) this.show(at, undefined, false);
    return this.view.querySelector<HTMLElement>(`[data-dl-target="${CSS.escape(id)}"]`) ?? undefined;
  }

  /** Shows `node` in focus. `from` is the element that moves into its place, for the glide. */
  private show(node: ChartNode, from: Element | undefined, announce: boolean): void {
    const before = from?.getBoundingClientRect();
    // Focus follows into the chart if it was in the chart or on the breadcrumb (which is rebuilt).
    const keyboard =
      this.view.contains(document.activeElement) || this.trail.contains(document.activeElement);
    this.focus = node;
    this.nodeOf.clear();
    this.controls = [];

    // Breadcrumb: the ancestors, then the focused node as the current location.
    const path: ChartNode[] = [];
    for (let n: ChartNode | undefined = node; n; n = n.parent) path.unshift(n);
    const ol = document.createElement('ol');
    for (const n of path) {
      const li = document.createElement('li');
      if (n === node) {
        const here = document.createElement('span');
        here.setAttribute('aria-current', 'location');
        here.textContent = n.text;
        li.append(here);
      } else {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = n.text;
        this.nodeOf.set(button, n);
        li.append(button);
      }
      ol.append(li);
    }
    this.trail.replaceChildren(ol);
    this.trail.hidden = path.length < 2;

    const up = document.createElement('div');
    up.className = 'dl-chart-up';
    if (node.parent) up.append(this.element(node.parent, 'parent'));
    const current = document.createElement('div');
    current.className = 'dl-chart-focus';
    const focused = this.element(node, 'current');
    current.append(focused);
    const children = document.createElement('ul');
    children.className = 'dl-chart-children';
    for (const child of node.children) {
      const li = document.createElement('li');
      li.append(this.element(child, 'child'));
      children.append(li);
    }
    this.view.replaceChildren(
      this.lines,
      ...(node.parent ? [up] : []),
      current,
      ...(node.children.length ? [children] : []),
    );
    this.draw();

    // Keyboard focus stays in the chart: on the focused node if it is a control, else the first.
    const target = this.controls.indexOf(focused as HTMLButtonElement);
    this.rove(target >= 0 ? target : node.parent && this.controls.length > 1 ? 1 : 0, keyboard);

    if (before) this.glide(focused, before);
    if (announce) {
      const count = node.children.length;
      const inside = node.parent ? `, in ${node.parent.text}` : '';
      this.status.textContent = `${node.text}: ${count} ${count === 1 ? 'item' : 'items'}${inside}`;
    }
  }

  private element(node: ChartNode, role: Role): HTMLElement {
    const opens = node.page !== undefined && (role === 'current' || node.children.length === 0);
    const moves = role === 'parent' || (role === 'child' && node.children.length > 0);
    const label = node.label.cloneNode(true) as Element;
    if (!opens && !moves) {
      const plain = document.createElement('span');
      plain.className = `dl-chart-node dl-chart-${role}`;
      plain.append(label);
      return plain;
    }
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `dl-chart-node dl-chart-${role}`;
    button.tabIndex = -1;
    button.append(label);
    if (opens) {
      button.classList.add('dl-has-page');
      button.dataset['dlTarget'] = node.page;
      if (isCardPage(node.page as string)) button.setAttribute('aria-haspopup', 'dialog');
    }
    if (role === 'current') button.setAttribute('aria-current', 'true');
    if (moves && node.children.length) {
      // How many are inside: a small count drawn by the stylesheet (generated content with empty
      // alternative text, so it is not part of the label), and said in the name, which starts
      // with the visible label (WCAG 2.5.3).
      const n = node.children.length;
      button.dataset['count'] = String(n);
      button.setAttribute(
        'aria-label',
        `${node.text}, ${role === 'parent' ? 'up one level' : `${n} inside`}`,
      );
    }
    this.nodeOf.set(button, node);
    this.controls.push(button);
    return button;
  }

  private activate(button: HTMLButtonElement): void {
    const node = this.nodeOf.get(button);
    if (!node) return;
    const role = button.classList.contains('dl-chart-current') ? 'current' : 'other';
    if (node.page !== undefined && (role === 'current' || node.children.length === 0)) {
      const request = new CustomEvent<PageRequestDetail>(PAGE_REQUEST, {
        bubbles: true,
        cancelable: true,
        detail: { id: node.page, trigger: button },
      });
      // No card took it: show the page's section, as the anchor does without JavaScript.
      if (this.host.dispatchEvent(request)) location.hash = node.page;
      return;
    }
    if (node !== this.focus) this.show(node, button, true);
  }

  private rove(i: number, focus: boolean): void {
    const button = this.controls[i];
    if (!button) return;
    this.controls[this.active]?.setAttribute('tabindex', '-1');
    button.tabIndex = 0;
    this.active = i;
    if (focus) button.focus();
  }

  private onKey(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const last = this.controls.length - 1;
    const at = this.active;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        this.rove(Math.min(at + 1, last), true);
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        this.rove(Math.max(at - 1, 0), true);
        break;
      case 'Home':
        this.rove(0, true);
        break;
      case 'End':
        this.rove(last, true);
        break;
      default:
        if (event.key.length === 1 && /\S/.test(event.key)) {
          const labels = this.controls.map((b) => this.nodeOf.get(b)?.text ?? '');
          const i = this.typeahead.next(event.key, labels, at);
          if (i !== undefined) this.rove(i, true);
          break;
        }
        return;
    }
    event.preventDefault();
  }

  /** The moved node glides from where it was; the rest fades in. Instant under reduced motion. */
  private glide(moved: Element, from: DOMRect): void {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const to = moved.getBoundingClientRect();
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.height / 2);
    moved.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], {
      duration: GLIDE_MS,
      easing: 'cubic-bezier(0.2, 0, 0, 1)',
    });
    for (const el of this.view.querySelectorAll('.dl-chart-lines, .dl-chart-node')) {
      if (el !== moved)
        el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: GLIDE_MS, easing: 'ease-out' });
    }
  }

  /** Draws the lines: parent to focus, then the rail the children hang from. */
  private draw(): void {
    const box = this.view.getBoundingClientRect();
    if (!box.width) return;
    const at = (el: Element) => {
      const r = el.getBoundingClientRect();
      return {
        left: r.left - box.left,
        right: r.right - box.left,
        top: r.top - box.top,
        bottom: r.bottom - box.top,
        cx: r.left - box.left + r.width / 2,
      };
    };
    const paths: [string, string][] = [];
    const line = (cls: string, ...pts: [number, number][]) =>
      paths.push([cls, 'M' + pts.map(([x, y]) => `${Math.round(x) + 0.5} ${Math.round(y) + 0.5}`).join('L')]);

    const current = at(this.view.querySelector('.dl-chart-current') as Element);
    const parent = this.view.querySelector('.dl-chart-parent');
    if (parent) {
      const p = at(parent);
      const mid = (p.bottom + current.top) / 2;
      line('dl-chart-stem', [p.cx, p.bottom], [p.cx, mid], [current.cx, mid], [current.cx, current.top]);
    }
    const kids = [...this.view.querySelectorAll('.dl-chart-child')].map(at);
    if (kids.length) {
      const rows: (typeof kids)[] = [];
      for (const k of kids) {
        const row = rows.find((r) => Math.abs((r[0]?.top ?? 0) - k.top) < 2);
        if (row) row.push(k);
        else rows.push([k]);
      }
      const railY = (row: typeof kids) => Math.min(...row.map((k) => k.top)) - RAIL;
      const first = railY(rows[0] as typeof kids);
      line('dl-chart-stem', [current.cx, current.bottom], [current.cx, first]);
      if (rows.length === 1) {
        const xs = [current.cx, ...kids.map((k) => k.cx)];
        line('dl-chart-rail', [Math.min(...xs), first], [Math.max(...xs), first]);
      } else {
        // Children wrap: a spine down the left joins one rail above each row.
        const spine = Math.min(...kids.map((k) => k.left)) - SPINE;
        const lastY = railY(rows.at(-1) as typeof kids);
        line('dl-chart-rail', [spine, first], [spine, lastY]);
        rows.forEach((row, i) => {
          const xs = [...row.map((k) => k.cx), ...(i === 0 ? [current.cx] : [])];
          line('dl-chart-rail', [spine, railY(row)], [Math.max(...xs), railY(row)]);
        });
      }
      for (const row of rows) for (const k of row) line('dl-chart-tap', [k.cx, railY(row)], [k.cx, k.top]);
    }

    this.lines.setAttribute('width', String(Math.ceil(box.width)));
    this.lines.setAttribute('height', String(Math.ceil(box.height)));
    this.lines.replaceChildren(
      ...paths.map(([cls, d]) => {
        const path = document.createElementNS(SVG, 'path');
        path.setAttribute('class', cls);
        path.setAttribute('d', d);
        return path;
      }),
    );
  }
}

/** Reads one list item of the static tree, with its subtree. */
function read(li: HTMLLIElement, parent: ChartNode | undefined): ChartNode {
  const row = li.querySelector(':scope > .dl-node');
  const label = row?.querySelector('.dl-label') ?? document.createElement('span');
  const hash = row instanceof HTMLAnchorElement ? row.hash.slice(1) : '';
  const node: ChartNode = {
    label,
    // Without the word joiner that keeps the card icon on the last word.
    text: (label.textContent ?? '').replace(/\u2060/g, '').trim(),
    page: hash ? decodeFragment(hash) : undefined,
    children: [],
    parent,
  };
  for (const child of li.querySelectorAll<HTMLLIElement>(':scope > ul > li'))
    node.children.push(read(child, node));
  return node;
}
