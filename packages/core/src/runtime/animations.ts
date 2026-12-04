/**
 * Several animations on one diagram (WBS 6.2.3; FR-61; D-031; design system: several
 * animations). One is active at a time, since they share the drawing. With two or more, a
 * labelled row of tabs above the controls chooses one: choosing stops the other and shows the
 * chosen animation's start state, so each plays independently from its own start.
 *
 * Off-screen pause (WBS 6.2.6, FR-70): when the drawing leaves the viewport the active animation
 * pauses, and it does not resume by itself.
 *
 * Print (WBS 6.3.1, FR-92): before printing, the active animation goes back to its start state.
 *
 * Tabs follow the ARIA tabs pattern: one tab stop, arrow keys, Home and End, and selection
 * follows focus (switching is instant).
 */
import type { Controls } from './controls.js';
import type { Player } from './player.js';

interface Entry {
  /** The `<dl-animation>`, for document order and ids. */
  readonly host: HTMLElement;
  readonly name: string;
  readonly player: Player;
  readonly controls: Controls;
}

const byFigure = new WeakMap<HTMLElement, DiagramAnimations>();

export class DiagramAnimations {
  private readonly entries: Entry[] = [];
  private active: Entry | undefined;
  private tablist: HTMLDivElement | undefined;
  private readonly tabs = new Map<Entry, HTMLButtonElement>();

  /** The animations of the diagram drawn in `figure`. */
  static of(figure: HTMLElement): DiagramAnimations {
    let it = byFigure.get(figure);
    if (!it) {
      it = new DiagramAnimations(figure);
      byFigure.set(figure, it);
    }
    return it;
  }

  private constructor(private readonly figure: HTMLElement) {
    // Clicking the drawing plays or pauses the active animation (FR-66).
    figure
      .querySelector('.dl-diagram-scroll')
      ?.addEventListener('click', () => this.active?.controls.playOrPause());
    // A printout shows the start state, with the step list under it (FR-92, WBS 6.3.1).
    figure.ownerDocument.defaultView?.addEventListener('beforeprint', () => this.active?.player.reset());
    // Off-screen, the animation pauses, and stays paused until asked to play (FR-70).
    if (typeof IntersectionObserver === 'function') {
      new IntersectionObserver((entries) => {
        if (entries.some((e) => !e.isIntersecting)) this.active?.player.pause();
      }).observe(figure);
    }
  }

  add(entry: Entry): void {
    this.entries.push(entry);
    this.entries.sort((a, b) =>
      a.host.compareDocumentPosition(b.host) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
    );
    entry.controls.root.id = `${entry.host.id}-controls`;
    this.figure.append(...this.entries.map((e) => e.controls.root));
    if (this.entries.length > 1) this.buildTabs();
    this.select(this.active ?? (this.entries[0] as Entry));
  }

  private select(entry: Entry): void {
    if (entry !== this.active) {
      this.active?.player.halt();
      this.active = entry;
      entry.player.reset(); // its own start state (FR-61)
    }
    for (const e of this.entries) {
      e.controls.root.hidden = e !== entry;
      const tab = this.tabs.get(e);
      if (!tab) continue;
      tab.setAttribute('aria-selected', String(e === entry));
      tab.tabIndex = e === entry ? 0 : -1;
    }
  }

  private buildTabs(): void {
    const doc = this.figure.ownerDocument;
    if (!this.tablist) {
      this.tablist = doc.createElement('div');
      this.tablist.className = 'dl-animation-tabs';
      this.tablist.setAttribute('role', 'tablist');
      this.tablist.setAttribute('aria-label', 'Animations');
      this.tablist.addEventListener('keydown', (event) => this.onKey(event));
    }
    for (const e of this.entries) {
      if (this.tabs.has(e)) continue;
      const tab = doc.createElement('button');
      tab.type = 'button';
      tab.className = 'dl-btn dl-animation-tab';
      tab.id = `${e.host.id}-tab`;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-controls', e.controls.root.id);
      tab.textContent = e.name;
      tab.addEventListener('click', () => this.select(e));
      this.tabs.set(e, tab);
      // The controls become the tab's panel, named by it.
      e.controls.root.setAttribute('role', 'tabpanel');
      e.controls.root.removeAttribute('aria-label');
      e.controls.root.setAttribute('aria-labelledby', tab.id);
    }
    this.tablist.replaceChildren(...this.entries.map((e) => this.tabs.get(e) as HTMLButtonElement));
    this.entries[0]?.controls.root.before(this.tablist);
  }

  private onKey(event: KeyboardEvent): void {
    const at = this.entries.findIndex((e) => this.tabs.get(e) === event.target);
    if (at < 0) return;
    const n = this.entries.length;
    const to =
      event.key === 'ArrowRight'
        ? (at + 1) % n
        : event.key === 'ArrowLeft'
          ? (at - 1 + n) % n
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? n - 1
              : -1;
    if (to < 0) return;
    event.preventDefault();
    const entry = this.entries[to] as Entry;
    this.select(entry);
    this.tabs.get(entry)?.focus();
  }
}
