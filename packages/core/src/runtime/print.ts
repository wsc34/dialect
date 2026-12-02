/**
 * Printing (WBS 3.3.6, FR-13 with FR-92): an orphan page is a collapsed `<details>` section,
 * which would print without its content. Collapsed ones open for the printout and close again
 * afterwards. (Card pages are restored by the card manager.)
 */
export function printOrphansOpen(doc: Document): void {
  const opened: HTMLDetailsElement[] = [];
  addEventListener('beforeprint', () => {
    for (const details of doc.querySelectorAll<HTMLDetailsElement>('details.dl-orphan:not([open])')) {
      details.open = true;
      opened.push(details);
    }
  });
  addEventListener('afterprint', () => {
    for (const details of opened.splice(0)) details.open = false;
  });
}
