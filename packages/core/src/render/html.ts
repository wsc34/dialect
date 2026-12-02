/**
 * HTML escaping. Every author string passes through one of these before it reaches output
 * (NFR-06). Ids and slugs are generated from `[a-z0-9-]` and checked again here.
 */

const TEXT: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
const ATTR: Readonly<Record<string, string>> = { ...TEXT, '"': '&quot;', "'": '&#39;' };

/** Escapes text content. */
export function text(value: string): string {
  return value.replace(/[&<>]/g, (c) => TEXT[c] as string);
}

/** Escapes a double-quoted attribute value. */
export function attr(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ATTR[c] as string);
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
