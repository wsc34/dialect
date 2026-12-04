/**
 * Browser runtime entry (WBS 3.1.2). Bundled by scripts/build-runtime.mjs into
 * dist/runtime/dialect.js: no dependencies (NFR-03), ≤ 30 KB gzipped (NFR-02), and no `eval`,
 * inline styles or HTML strings, so it runs under a strict CSP (D-041).
 *
 * Adds `dl-js` to the root element first, so the stylesheet can hide no-JS-only content
 * without a flash, then registers the custom elements.
 */
import { defineElements } from './elements.js';
import { printOrphansOpen } from './print.js';
import { watchTables } from './tables.js';

if (typeof document !== 'undefined' && typeof customElements !== 'undefined') {
  document.documentElement.classList.add('dl-js');
  defineElements();
  printOrphansOpen(document);
  watchTables(document);
}
