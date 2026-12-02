/**
 * "Did you mean …?" suggestions (FR-15). WBS 2.4.1 builds the full diagnostic model on this.
 */

/** Strings longer than this are never compared, so suggestion cost stays bounded. */
const MAX_LENGTH = 200;
/** At most this many candidates are compared per suggestion (A1-05: thousands of orphans). */
const MAX_CANDIDATES = 500;

/**
 * A shared limit on comparisons for one pass over a document. When it runs out, later
 * diagnostics simply have no "did you mean" (they are still reported). Only hostile or
 * pathological documents ever reach it.
 */
export class SuggestionBudget {
  constructor(public remaining = 50_000) {}
}

/**
 * Levenshtein distance by code point. With `limit`, stops early and returns `limit + 1` as soon
 * as the distance must exceed it.
 */
export function levenshtein(a: string, b: string, limit = Infinity): number {
  const x = [...a];
  const y = [...b];
  if (x.length === 0) return Math.min(y.length, limit + 1);
  if (y.length === 0) return Math.min(x.length, limit + 1);
  let previous = Array.from({ length: y.length + 1 }, (_, k) => k);
  for (let i = 1; i <= x.length; i++) {
    const current = [i];
    let rowMin = i;
    for (let j = 1; j <= y.length; j++) {
      const cost = x[i - 1] === y[j - 1] ? 0 : 1;
      const value = Math.min(
        (previous[j] ?? 0) + 1,
        (current[j - 1] ?? 0) + 1,
        (previous[j - 1] ?? 0) + cost,
      );
      current[j] = value;
      if (value < rowMin) rowMin = value;
    }
    if (rowMin > limit) return limit + 1;
    previous = current;
  }
  return Math.min(previous[y.length] ?? 0, limit + 1);
}

/**
 * The candidate nearest to `target`, compared by key (lower case), if its distance is at most
 * `ratio` of the target's length (40 % by default, grammar §4.2). Ties go to the earliest candidate.
 */
export function nearest(
  target: string,
  candidates: Iterable<string>,
  ratio = 0.4,
  budget?: SuggestionBudget,
): string | undefined {
  const key = target.toLowerCase();
  if (key.length === 0 || key.length > MAX_LENGTH) return undefined;
  const limit = Math.max(1, Math.floor(key.length * ratio));
  let best: string | undefined;
  let bestDistance = Infinity;
  let compared = 0;
  for (const candidate of candidates) {
    const other = candidate.toLowerCase();
    if (other === key || other.length > MAX_LENGTH || Math.abs(other.length - key.length) > limit) continue;
    if (++compared > MAX_CANDIDATES) break;
    if (budget && budget.remaining-- <= 0) break;
    const d = levenshtein(key, other, Math.min(limit, bestDistance - 1));
    if (d <= limit && d < bestDistance) {
      best = candidate;
      bestDistance = d;
    }
  }
  return best;
}
