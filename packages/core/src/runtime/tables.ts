/**
 * Tables (WBS 4.2.1, FR-40; A3-08). The static output makes every table group a tab stop, so
 * that a table too wide for its column can be scrolled from the keyboard; the width is not
 * known until layout. With the runtime, a table is a tab stop only while it actually overflows.
 * A table that fits is still a labelled group, just not a stop. Without JavaScript nothing
 * changes.
 */
const watched = new WeakSet<Element>();
let observer: ResizeObserver | undefined;

/** Keeps `tabindex` on each `.dl-table` under `root` in step with whether it scrolls. */
export function watchTables(root: ParentNode): void {
  if (typeof ResizeObserver === 'undefined') return;
  observer ??= new ResizeObserver((entries) => {
    for (const entry of entries) {
      const group = entry.target.closest('.dl-table');
      if (group) update(group as HTMLElement);
    }
  });
  for (const group of root.querySelectorAll<HTMLElement>('.dl-table')) {
    if (watched.has(group)) continue;
    watched.add(group);
    // The group's box changes with the column; the table's with its content (fonts, images).
    observer.observe(group);
    const table = group.querySelector(':scope > table');
    if (table) observer.observe(table);
  }
}

function update(group: HTMLElement): void {
  if (group.scrollWidth > group.clientWidth + 1) group.tabIndex = 0;
  else if (group !== group.ownerDocument.activeElement) group.removeAttribute('tabindex');
}
