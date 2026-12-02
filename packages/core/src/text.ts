/**
 * Text normalisation shared by titles and names (D-012).
 */

/** Matching key for plain text: NFC, trimmed, whitespace collapsed, lower-cased (locale-independent). */
export function textKey(text: string): string {
  return text.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Display form of plain text: NFC, trimmed, whitespace collapsed (case kept). */
export function cleanText(text: string): string {
  return text.normalize('NFC').trim().replace(/\s+/g, ' ');
}

/** Width of leading whitespace in columns (tabs advance to the next multiple of 4) and its length. */
export function measureIndent(text: string): { columns: number; length: number } {
  let columns = 0;
  let length = 0;
  for (const ch of text) {
    if (ch === ' ') columns++;
    else if (ch === '\t') columns += 4 - (columns % 4);
    else break;
    length++;
  }
  return { columns, length };
}
