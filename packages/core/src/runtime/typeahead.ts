/**
 * Typeahead (WBS 3.2.3, reused by the tree chart in 5.4.3): typing characters moves to the next
 * item whose label starts with them. Characters typed within `timeout` ms add to the search;
 * pressing one letter repeatedly cycles through the items that start with it.
 *
 * The clock is injected (A2-16), so tests do not depend on the wall clock.
 */
export class Typeahead {
  private typed = '';
  private typedAt = -Infinity;

  constructor(
    private readonly now: () => number = () => Date.now(),
    readonly timeout = 500,
  ) {}

  /**
   * The index of the item to move to after `key`, given the labels in order and the current
   * index, or undefined if none matches.
   */
  next(key: string, labels: readonly string[], at: number): number | undefined {
    const now = this.now();
    this.typed = now - this.typedAt > this.timeout ? key.toLowerCase() : this.typed + key.toLowerCase();
    this.typedAt = now;
    const repeated = [...this.typed].every((c) => c === this.typed[0]);
    if (repeated) this.typed = this.typed[0] ?? '';
    // A new search starts after the current item; a longer one may stay on it.
    const start = this.typed.length === 1 ? at + 1 : at;
    for (let k = 0; k < labels.length; k++) {
      const i = (start + k) % labels.length;
      if ((labels[i] ?? '').trim().toLowerCase().startsWith(this.typed)) return i;
    }
    return undefined;
  }
}
