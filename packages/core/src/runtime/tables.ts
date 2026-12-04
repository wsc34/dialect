/**
 * Scrolling groups: tables (WBS 4.2.1, FR-40; A3-08) and diagrams (WBS 5.3.1). The static
 * output makes every such group a tab stop, so that one too wide for its column can be scrolled
 * from the keyboard; the width is not known until layout. With the runtime, a group is a tab stop
 * only while it actually overflows. One that fits is still a labelled group, just not a stop.
 * Without JavaScript nothing changes.
 */
const GROUPS = '.dl-table, .dl-diagram-scroll';
const watched = new WeakSet<Element>();
let observer: ResizeObserver | undefined;

/** Keeps `tabindex` on each scrolling group under `root` in step with whether it scrolls. */
export function watchTables(root: ParentNode): void {
  if (typeof ResizeObserver === 'undefined') return;
  observer ??= new ResizeObserver((entries) => {
    for (const entry of entries) {
      const group = entry.target.closest(GROUPS);
      if (group) update(group as HTMLElement);
    }
  });
  for (const group of root.querySelectorAll<HTMLElement>(GROUPS)) {
    if (watched.has(group)) continue;
    watched.add(group);
    // The group's box changes with the column; the table's with its content (fonts, images).
    observer.observe(group);
    const table = group.querySelector(':scope > table, :scope > svg');
    if (table) observer.observe(table);
  }
}

function update(group: HTMLElement): void {
  if (group.scrollWidth > group.clientWidth + 1) group.tabIndex = 0;
  else if (group !== group.ownerDocument.activeElement) group.removeAttribute('tabindex');
}
