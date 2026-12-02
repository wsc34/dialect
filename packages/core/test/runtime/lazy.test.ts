/**
 * WBS 3.1.2: lazy-upgrade scheduling, with a fake IntersectionObserver.
 */
import { describe, expect, it, vi } from 'vitest';
import { LazyUpgrader, type Entry, type ObserverFactory, type Upgradable } from '../../src/runtime/lazy.js';

class Item implements Upgradable {
  upgrades = 0;
  constructor(readonly fail = false) {}
  upgrade(): void {
    this.upgrades++;
    if (this.fail) throw new Error('broken component');
  }
}

function fakeObserver() {
  const observed = new Set<Item>();
  let callback: ((entries: readonly Entry<Item>[]) => void) | undefined;
  let created = 0;
  const factory: ObserverFactory<Item> = (cb) => {
    created++;
    callback = cb;
    return { observe: (t) => observed.add(t), unobserve: (t) => observed.delete(t) };
  };
  const show = (...targets: Item[]) =>
    callback?.(targets.map((target) => ({ target, isIntersecting: true })));
  const hide = (...targets: Item[]) =>
    callback?.(targets.map((target) => ({ target, isIntersecting: false })));
  return { factory, observed, show, hide, created: () => created };
}

describe('lazy upgrade (WBS 3.1.2)', () => {
  it('upgrades only when an element comes near the viewport, exactly once', () => {
    const fake = fakeObserver();
    const lazy = new LazyUpgrader(fake.factory, vi.fn());
    const a = new Item();
    const b = new Item();
    lazy.add(a);
    lazy.add(b);
    expect(a.upgrades + b.upgrades).toBe(0);
    fake.hide(a);
    expect(a.upgrades).toBe(0);
    fake.show(a);
    fake.show(a);
    expect(a.upgrades).toBe(1);
    expect(b.upgrades).toBe(0);
    expect(fake.observed.has(a)).toBe(false); // no longer watched
    expect(fake.observed.has(b)).toBe(true);
    expect(fake.created()).toBe(1); // one shared observer
  });

  it('does not re-observe an upgraded element that is moved in the DOM', () => {
    const fake = fakeObserver();
    const lazy = new LazyUpgrader(fake.factory, vi.fn());
    const a = new Item();
    lazy.add(a);
    fake.show(a);
    lazy.remove(a);
    lazy.add(a);
    expect(fake.observed.has(a)).toBe(false);
    expect(a.upgrades).toBe(1);
  });

  it('stops watching an element removed before it was seen', () => {
    const fake = fakeObserver();
    const lazy = new LazyUpgrader(fake.factory, vi.fn());
    const a = new Item();
    lazy.add(a);
    lazy.remove(a);
    expect(fake.observed.size).toBe(0);
  });

  it('upgrades immediately on request, e.g. for a deep link', () => {
    const fake = fakeObserver();
    const lazy = new LazyUpgrader(fake.factory, vi.fn());
    const a = new Item();
    lazy.add(a);
    lazy.now(a);
    fake.show(a);
    expect(a.upgrades).toBe(1);
    expect(lazy.isUpgraded(a)).toBe(true);
  });

  it('upgrades at once when the browser has no IntersectionObserver', () => {
    const lazy = new LazyUpgrader<Item>(undefined, vi.fn());
    const a = new Item();
    lazy.add(a);
    expect(a.upgrades).toBe(1);
  });

  it('reports a failing upgrade and carries on with the others', () => {
    const fake = fakeObserver();
    const report = vi.fn();
    const lazy = new LazyUpgrader(fake.factory, report);
    const bad = new Item(true);
    const good = new Item();
    lazy.add(bad);
    lazy.add(good);
    fake.show(bad, good);
    expect(report).toHaveBeenCalledOnce();
    expect(report.mock.calls[0]?.[1]).toBe(bad);
    expect(good.upgrades).toBe(1);
    fake.show(bad);
    expect(bad.upgrades).toBe(1); // never retried
  });
});
