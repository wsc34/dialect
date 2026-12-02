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

export const READY = 'data-dl-ready';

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
  (error, target) =>
    console.error(`Dialect: <${target.localName}> could not start; showing its static form.`, error),
);

export abstract class DialectElement extends HTMLElement implements Upgradable {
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

export class DlTree extends DialectElement {
  protected enhance(): void {}
}

export class DlPage extends DialectElement {
  protected enhance(): void {}
}

export class DlDiagram extends DialectElement {
  protected enhance(): void {}
}

export class DlAnimation extends DialectElement {
  protected enhance(): void {}
}

export const ELEMENTS: Readonly<Record<string, CustomElementConstructor>> = {
  'dl-tree': DlTree,
  'dl-page': DlPage,
  'dl-diagram': DlDiagram,
  'dl-animation': DlAnimation,
};

/** Registers every element once. Safe if the runtime is loaded twice (e.g. by two embeds). */
export function defineElements(registry: CustomElementRegistry = customElements): void {
  for (const [name, constructor] of Object.entries(ELEMENTS)) {
    if (!registry.get(name)) registry.define(name, constructor);
  }
}
