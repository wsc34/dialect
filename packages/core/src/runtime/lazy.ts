/**
 * Lazy upgrade (WBS 3.1.2, FR-35, FR-59): a component does its work only when it comes near the
 * viewport. One shared observer serves every component on the page.
 *
 * DOM-free on purpose, so the scheduling rules are unit-tested in Node with a fake observer;
 * the elements themselves are tested in real browsers (WBS 3.1.3).
 */

/** The part of IntersectionObserver this module needs. */
export interface ObserverLike<T> {
  observe(target: T): void;
  unobserve(target: T): void;
}

export interface Entry<T> {
  readonly target: T;
  readonly isIntersecting: boolean;
}

export type ObserverFactory<T> = (callback: (entries: readonly Entry<T>[]) => void) => ObserverLike<T>;

/** Something that can be upgraded once. */
export interface Upgradable {
  upgrade(): void;
}

/** How far outside the viewport an element starts upgrading, so it is ready when seen. */
export const ROOT_MARGIN = '200px 0px';

export class LazyUpgrader<T extends Upgradable> {
  private observer: ObserverLike<T> | undefined;
  private readonly done = new WeakSet<T>();

  /**
   * @param factory Creates the shared observer; `undefined` when the browser has none, in which
   *   case every element upgrades as soon as it is added.
   * @param report Receives errors thrown by an upgrade. The element keeps its static markup, and
   *   the other elements are not affected.
   */
  constructor(
    private readonly factory: ObserverFactory<T> | undefined,
    private readonly report: (error: unknown, target: T) => void,
  ) {}

  /** Call when an element is connected. */
  add(target: T): void {
    if (this.done.has(target)) return;
    if (!this.factory) {
      this.run(target);
      return;
    }
    this.observer ??= this.factory((entries) => {
      for (const entry of entries) if (entry.isIntersecting) this.run(entry.target);
    });
    this.observer.observe(target);
  }

  /** Call when an element is disconnected before it was upgraded. */
  remove(target: T): void {
    this.observer?.unobserve(target);
  }

  /** Upgrades now, e.g. when a deep link targets an element still off-screen. */
  now(target: T): void {
    this.run(target);
  }

  isUpgraded(target: T): boolean {
    return this.done.has(target);
  }

  private run(target: T): void {
    if (this.done.has(target)) return;
    this.done.add(target);
    this.observer?.unobserve(target);
    try {
      target.upgrade();
    } catch (error) {
      this.report(error, target);
    }
  }
}
