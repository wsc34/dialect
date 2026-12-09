/**
 * Value badge geometry (FR-57, A4-02, D-097). A badge is a pill over its element's top-right
 * corner. It is never wider than `BADGE.maxWidth`, so it covers a fixed corner of the top edge
 * that the layout keeps free of ports: no line ever runs under a badge, whatever the value.
 *
 * Shared by the build-time renderer and the browser player (WBS 6.2.1), so it lives with the
 * runtime: pure, and free of the DOM.
 */

/** Advance of every character of the mono face, per em (the generated font metrics' value). */
export const MONO_EM = 0.632;

export const BADGE = {
  size: 12,
  height: 17,
  /** Text padding inside the pill. */
  pad: 5,
  minWidth: 18,
  /** Widest a badge is drawn: five characters of the mono face (D-097). */
  maxWidth: 48,
  /** The pill overhangs the element's top-right corner by this much. */
  overhang: 6,
} as const;

/** How far in from an element's right edge the badge reaches along its top edge. */
export const BADGE_CORNER = BADGE.maxWidth - BADGE.overhang;

/**
 * `value` as drawn in a badge on an element `width` wide: cut with "…" so the badge is no wider
 * than the element or `BADGE.maxWidth` (A4-02, D-097). The full value is the badge's `<title>`.
 */
export function badgeText(raw: string, width: number): string {
  // One line, always: WebKit's renderer crashed drawing a line separator in a token (WBS 8.2.1).
  const value = raw.replace(/[\u0085\u2028\u2029]/g, ' ');
  const chars = [...value];
  const room = Math.min(width, BADGE.maxWidth) - 2 * BADGE.pad;
  const fits = Math.max(1, Math.floor(room / (MONO_EM * BADGE.size)));
  return chars.length <= fits ? value : `${chars.slice(0, Math.max(1, fits - 1)).join('')}…`;
}

export function badgeWidth(value: string): number {
  const chars = [...value].length;
  return Math.max(BADGE.minWidth, Math.ceil(chars * MONO_EM * BADGE.size) + 2 * BADGE.pad);
}
