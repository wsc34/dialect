/**
 * HTML escaping. Every author string passes through one of these before it reaches output
 * (NFR-06). Ids and slugs are generated from `[a-z0-9-]` and checked again here.
 */

const TEXT: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
const ATTR: Readonly<Record<string, string>> = { ...TEXT, '"': '&quot;', "'": '&#39;' };

/** U+0000 is an HTML parse error; it becomes U+FFFD, as CommonMark does for prose (A1-08). */
const NUL = String.fromCharCode(0);
const REPLACEMENT = String.fromCharCode(0xfffd);

/** Escapes text content. */
export function text(value: string): string {
  return value.replaceAll(NUL, REPLACEMENT).replace(/[&<>]/g, (c) => TEXT[c] as string);
}

/** Escapes a double-quoted attribute value. */
export function attr(value: string): string {
  return value.replaceAll(NUL, REPLACEMENT).replace(/[&<>"']/g, (c) => ATTR[c] as string);
}

/** An id or slug we generated. Anything else is a bug, so it is replaced rather than trusted. */
export function ident(value: string): string {
  return /^[A-Za-z][\w.-]*$|^[a-z0-9][a-z0-9-]*$/.test(value) ? value : 'invalid-id';
}

/**
 * HTML id of an internal block or node (e.g. `dl_tree0`, `dl_tree0.n7`). Page slugs use only
 * `[a-z0-9-]`, so the `_` keeps the two id spaces from ever colliding.
 */
export function internalId(id: string): string {
  return ident(`dl_${id}`);
}

/** Makes HTML ids for one compiled document, optionally prefixed (CompileOptions.idPrefix). */
export interface Ids {
  /** Id of a page section (and its `#` link target). */
  slug(slug: string): string;
  /** Id of an internal block or node. */
  internal(id: string): string;
}

/**
 * `prefix` must be `[a-z][a-z0-9-]*`. It is joined with `_`, which slugs never contain, so two
 * documents with different prefixes can share one HTML page without any id colliding.
 */
export function makeIds(prefix?: string): Ids {
  if (prefix === undefined) return { slug: ident, internal: internalId };
  if (!/^[a-z][a-z0-9-]*$/.test(prefix)) {
    throw new RangeError(`idPrefix must match [a-z][a-z0-9-]*, got ${JSON.stringify(prefix)}`);
  }
  return {
    slug: (slug) => ident(`${prefix}_${slug}`),
    internal: (id) => internalId(`${prefix}_${id}`),
  };
}
