/**
 * Dialect's custom elements (WBS 3.1.2, ADR 002): light DOM, enhancing the static HTML in place.
 *
 * Each element upgrades lazily (lazy.ts). Until then, and if JavaScript never runs, the static
 * markup is the content (FR-93). An upgrade marks the element with `data-dl-ready`, which the
 * stylesheet uses to switch from the static to the interactive presentation.
 *
 * The component behaviour (tree, cards, diagrams, animations) is added by later work packages,
 * each overriding `enhance()`.
 */
import { LazyUpgrader, ROOT_MARGIN, type Upgradable } from './lazy.js';
import { holdCardPage } from './cards.js';
import { ChartController } from './chart.js';
import { DiagramAnimations } from './animations.js';
import { Controls } from './controls.js';
import { Player, readTimeline } from './player.js';
import { TreeController } from './tree.js';

const READY = 'data-dl-ready';

const upgrader = new LazyUpgrader<DialectElement>(
  typeof IntersectionObserver === 'function'
    ? (callback) =>
        new IntersectionObserver(
          (entries) =>
            callback(
              entries.map((e) => ({ target: e.target as DialectElement, isIntersecting: e.isIntersecting })),
            ),
          { rootMargin: ROOT_MARGIN },
        )
    : undefined,
  (error, target) => {
    // The stylesheet shows a failed element's static form in full (D-122).
    target.setAttribute('data-dl-failed', '');
    console.error(`Dialect: <${target.localName}> could not start; showing its static form.`, error);
  },
);

abstract class DialectElement extends HTMLElement implements Upgradable {
  connectedCallback(): void {
    upgrader.add(this);
  }

  disconnectedCallback(): void {
    upgrader.remove(this);
  }

  /** Called once, when the element first comes near the viewport. */
  upgrade(): void {
    this.enhance();
    this.setAttribute(READY, '');
  }

  /** Upgrades now, for example before a deep link scrolls to it. */
  upgradeNow(): void {
    upgrader.now(this);
  }

  protected abstract enhance(): void;
}

/**
 * Tree: a chart by default (5.4.3, chart.ts), or the collapsible outline with `layout=outline`
 * (3.2.x, tree.ts). Without JavaScript the static list is fully expanded (FR-93).
 */
class DlTree extends DialectElement {
  private chart: ChartController | undefined;

  protected enhance(): void {
    const list = this.querySelector<HTMLUListElement>(':scope > .dl-tree > ul');
    if (!list) return;
    if (this.dataset['layout'] === 'outline')
      new TreeController(this, list).start(this.dataset['open'] ?? '2');
    else (this.chart = new ChartController(this, list)).start();
  }

  /**
   * Starts the tree if it has not, and returns its shown node that opens page `id`: a chart
   * moves to show it (A4-01). Used by cards to return focus after a deep-linked card closes.
   */
  reveal(id: string): HTMLElement | undefined {
    if (!this.querySelector(`[data-dl-target="${CSS.escape(id)}"], a[href="#${CSS.escape(id)}"]`))
      return undefined;
    this.upgradeNow();
    if (this.chart) return this.chart.reveal(id);
    const row = this.querySelector<HTMLElement>(`[data-dl-target="${CSS.escape(id)}"]`);
    return row?.checkVisibility() ? row : undefined;
  }
}

/**
 * Card page (WBS 3.3.1). Upgrades at once, not lazily: with JavaScript its section is hidden,
 * so it would never come into view, and its content must move into a template before anything
 * inside it starts (FR-35).
 */
class DlPage extends DialectElement {
  override connectedCallback(): void {
    const doc = this.ownerDocument;
    if (doc.readyState === 'loading') {
      doc.addEventListener('DOMContentLoaded', () => this.upgradeNow(), { once: true });
    } else {
      this.upgradeNow();
    }
  }

  protected enhance(): void {
    // A nested page is held by its outer page, from inside that page's template.
    if (!this.isConnected || this.parentElement?.closest('dl-page')) return;
    holdCardPage(this);
  }
}

class DlDiagram extends DialectElement {
  protected enhance(): void {
    // Its animations' controls go under the drawing, even when an animation block is far away
    // in the document and not yet near the viewport (WBS 6.2.2).
    const selector = `dl-animation[data-for="${CSS.escape(this.id)}"]`;
    for (const a of this.ownerDocument.querySelectorAll<DialectElement>(selector)) a.upgradeNow();
  }
}

/**
 * Animation (WBS 6.2.1): replays its precomputed timeline on its diagram (player.ts). Without
 * JavaScript, or on a diagram shown as lists, the static step list is the content.
 */
class DlAnimation extends DialectElement {
  private player: Player | undefined;

  protected enhance(): void {
    const host = this.ownerDocument.getElementById(this.dataset['for'] ?? '');
    const figure = host?.querySelector('figure.dl-figure-drawn');
    const svg = figure?.querySelector('svg.dl-diagram-svg');
    if (!host || !figure || !(svg instanceof SVGSVGElement)) return; // not drawn: nothing to animate
    const ms = (v: string | undefined, fallback: number): number => {
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 ? n : fallback;
    };
    const hooks: { update?: () => void; step?: (caption: string) => void } = {};
    const player = new Player(
      svg,
      host.querySelector('.dl-diagram-text'),
      readTimeline(this.dataset['timeline']),
      { travel: ms(this.dataset['duration'], 900), hold: ms(this.dataset['hold'], 300) },
      { onChange: () => hooks.update?.(), onStep: (_, caption) => hooks.step?.(caption) },
    );
    const name = this.querySelector('.dl-animation-name')?.textContent ?? 'Animation';
    const controls = new Controls(this.ownerDocument, name, player);
    hooks.update = () => controls.update();
    hooks.step = (caption) => controls.stepStarted(caption);
    // Under the drawing, with a tab per animation when there are several (FR-61).
    DiagramAnimations.of(figure as HTMLElement).add({ host: this, name, player, controls });
    this.player = player;
    // The static step list gives way to the controls on screen (print keeps it, 6.3.1); the
    // whole block too, unless it holds more (the not-understood lines, FR-18).
    const block = this.querySelector('.dl-animation');
    const replaced = [...(block?.children ?? [])].every((c) =>
      c.matches('.dl-animation-name, .dl-start, .dl-steps'),
    );
    this.setAttribute('data-dl-player', replaced ? 'all' : '');
  }

  /** A card closing takes its content out of the page: pause, and stay paused (FR-70). */
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.player?.pause();
  }

  /** Plays the remaining steps, resumes, or replays from the start once finished (FR-66). */
  play(): Promise<void> {
    this.upgradeNow();
    return this.player?.play() ?? Promise.resolve();
  }

  pause(): void {
    this.player?.pause();
  }

  /** Plays the next step only. */
  stepForward(): Promise<void> {
    this.upgradeNow();
    return this.player?.stepForward() ?? Promise.resolve();
  }

  /** The previous state, at once (D-029). */
  stepBack(): void {
    this.player?.stepBack();
  }

  /** Back to the start state at once (D-029). */
  reset(): void {
    this.player?.reset();
  }

  /** Steps completed. */
  get position(): number {
    return this.player?.position ?? 0;
  }
}

/** `dl-page` first: card content moves into its template before anything inside it starts. */
const ELEMENTS: Readonly<Record<string, CustomElementConstructor>> = {
  'dl-page': DlPage,
  'dl-tree': DlTree,
  'dl-diagram': DlDiagram,
  'dl-animation': DlAnimation,
};

/** Registers every element once. Safe if the runtime is loaded twice (e.g. by two embeds). */
export function defineElements(registry: CustomElementRegistry = customElements): void {
  for (const [name, constructor] of Object.entries(ELEMENTS)) {
    if (!registry.get(name)) registry.define(name, constructor);
  }
}
