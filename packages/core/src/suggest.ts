/**
 * "Did you mean …?" suggestions (FR-15). WBS 2.4.1 builds the full diagnostic model on this.
 */

/** Strings longer than this are never compared, so suggestion cost stays bounded. */
const MAX_LENGTH = 200;

/** Levenshtein distance by code point. */
export function levenshtein(a: string, b: string): number {
  const x = [...a];
  const y = [...b];
  if (x.length === 0) return y.length;
  if (y.length === 0) return x.length;
  let previous = Array.from({ length: y.length + 1 }, (_, k) => k);
  for (let i = 1; i <= x.length; i++) {
    const current = [i];
    for (let j = 1; j <= y.length; j++) {
      const cost = x[i - 1] === y[j - 1] ? 0 : 1;
      current[j] = Math.min((previous[j] ?? 0) + 1, (current[j - 1] ?? 0) + 1, (previous[j - 1] ?? 0) + cost);
    }
    previous = current;
  }
  return previous[y.length] ?? 0;
}

/**
 * The candidate nearest to `target`, compared by key (lower case), if its distance is at most
 * `ratio` of the target's length (40 % by default, grammar §4.2). Ties go to the earliest candidate.
 */
export function nearest(target: string, candidates: Iterable<string>, ratio = 0.4): string | undefined {
  const key = target.toLowerCase();
  if (key.length === 0 || key.length > MAX_LENGTH) return undefined;
  const limit = Math.max(1, Math.floor(key.length * ratio));
  let best: string | undefined;
  let bestDistance = Infinity;
  for (const candidate of candidates) {
    const other = candidate.toLowerCase();
    if (other === key || other.length > MAX_LENGTH || Math.abs(other.length - key.length) > limit) continue;
    const d = levenshtein(key, other);
    if (d <= limit && d < bestDistance) {
      best = candidate;
      bestDistance = d;
    }
  }
  return best;
}
