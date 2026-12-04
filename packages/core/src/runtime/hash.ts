/**
 * Decoding the fragment of a URL or link (A2-10). Dialect's own ids never need escapes, but a
 * host may rewrite links, and `decodeURIComponent` throws on a stray `%`: a throw while a tree
 * is upgrading would leave it half done. A fragment that does not decode is used as written.
 */
export function decodeFragment(fragment: string): string {
  try {
    return decodeURIComponent(fragment);
  } catch {
    return fragment;
  }
}
