// Builds docs/design/mockups/index.html (WBS 1.2.7). Static mock-ups for Gate 3, not production code.
// Usage: node docs/design/mockups/build-mockups.mjs
import { writeFileSync } from 'node:fs';

// --- Reference-sample geometry (bus template, ADR 003) ----------------------
const E = {
  CPU: { x: 96, y: 16, w: 372, h: 92, container: true },
  CU: { x: 112, y: 52, w: 56, h: 40 }, PC: { x: 184, y: 52, w: 56, h: 40 }, MAR: { x: 256, y: 52, w: 56, h: 40 },
  MDR: { x: 328, y: 52, w: 56, h: 40 }, CIR: { x: 400, y: 52, w: 56, h: 40 },
  'Main Memory': { x: 508, y: 36, w: 112, h: 72 },
};
const RAIL = { address: 148, data: 176, control: 204 };
const taps = [ // [bus, element, x, arrowIntoElement]
  ['address', 'MAR', 284, false], ['address', 'Main Memory', 536, true],
  ['data', 'MDR', 356, false], ['data', 'Main Memory', 564, false],
  ['control', 'CU', 140, false], ['control', 'Main Memory', 592, false],
];
const rails = [['address', 268, 552, false], ['data', 340, 580, true], ['control', 124, 608, true]]; // [label, x0, x1, twoWay]
const bottom = (e) => E[e].y + E[e].h;

// Polyline routes for tokens (corner points), as the timeline compiler will emit them (ADR 004).
const routes = {
  'MAR>MM': [[284, 92], [284, 148], [536, 148], [536, 108]],
  'CU>MM': [[140, 92], [140, 204], [592, 204], [592, 108]],
};
const at = (pts, f) => { // point at fraction f of the polyline length
  const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
  let d = f * seg.reduce((a, b) => a + b, 0);
  for (let i = 0; i < seg.length; i++) { if (d <= seg[i]) { const t = d / seg[i]; return [pts[i][0] + t * (pts[i + 1][0] - pts[i][0]), pts[i][1] + t * (pts[i + 1][1] - pts[i][1])]; } d -= seg[i]; }
  return pts.at(-1);
};

function diagram({ values = {}, tokens = [], highlight = [], title }) {
  let s = `<svg class="dl-diagram" viewBox="0 0 640 232" role="img" aria-label="${title}">
  <defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="dl-arrowhead"/></marker>
  <marker id="arrow-bus" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L10 5L0 10z" class="dl-arrowhead-bus"/></marker></defs>`;
  for (const [name, e] of Object.entries(E)) {
    const hl = highlight.includes(name) ? ' is-highlight' : '';
    s += e.container
      ? `<g class="dl-container"><rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" rx="14"/><text x="${e.x + 12}" y="${e.y + 19}">${name}</text></g>`
      : `<g class="dl-element${hl}"><rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" rx="8"/><text x="${e.x + e.w / 2}" y="${e.y + e.h / 2}">${name}</text></g>`;
  }
  // rails, then taps (halo first so crossings read as crossings, not junctions)
  for (const [label, x0, x1, two] of rails) {
    s += `<path class="dl-bus-rail" d="M${x0} ${RAIL[label]}H${x1}"/>`;
    s += `<text class="dl-bus-label" x="${x0 - 8}" y="${RAIL[label]}">${label}${two ? ' ⇄' : ''}</text>`;
  }
  for (const [bus, el, x, arrow] of taps) {
    const y0 = bottom(el), y1 = RAIL[bus];
    s += `<path class="dl-halo" d="M${x} ${y0}V${y1}"/>`;
    s += arrow
      ? `<path class="dl-bus-tap" d="M${x} ${y1}V${y0 + 1}" marker-end="url(#arrow-bus)"/>`
      : `<path class="dl-bus-tap" d="M${x} ${y0}V${y1}"/>`;
    s += `<circle class="dl-junction" cx="${x}" cy="${y1}" r="3.5"/>`;
  }
  s += `<path class="dl-wire" d="M240 72H255" marker-end="url(#arrow)"/><path class="dl-wire" d="M384 72H399" marker-end="url(#arrow)"/>`;
  for (const [name, v] of Object.entries(values)) {
    const e = E[name], w = Math.max(18, v.length * 7.4 + 10);
    s += `<g class="dl-badge"><rect x="${e.x + e.w - w + 6}" y="${e.y - 9}" width="${w}" height="17" rx="4"/><text x="${e.x + e.w - w / 2 + 6}" y="${e.y - 0.5}">${v}</text></g>`;
  }
  for (const { label, route, f } of tokens) {
    const [x, y] = at(routes[route], f), w = Math.max(36, label.length * 7.8 + 16);
    s += `<g class="dl-token"><rect x="${x - w / 2}" y="${y - 10}" width="${w}" height="20" rx="10"/><text x="${x}" y="${y}">${label}</text></g>`;
  }
  return s + '</svg>';
}

const icon = {
  play: '<path d="M7 5v14l11-7z"/>', pause: '<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/>',
  back: '<path d="M7 6h2v12H7zM18 6v12l-8-6z"/>', fwd: '<path d="M15 6h2v12h-2zM6 6v12l8-6z"/>',
  reset: '<path d="M12 5a7 7 0 1 1-6.6 4.7l1.9.6A5 5 0 1 0 12 7v3L7.5 6 12 2z"/>',
  card: '<path d="M4 6h11v12H4zM17 8h3v12H9v-2h11z" fill-rule="evenodd"/>', close: '<path d="M6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12 19 6.4 17.6 5 12 10.6z"/>',
  chevDown: '<path d="M7 9l5 5 5-5z"/>', chevRight: '<path d="M9 7l5 5-5 5z"/>',
};
const svgIcon = (n, cls = 'dl-icon') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${icon[n]}</svg>`;

const controls = (playing, step) => `<div class="dl-controls" role="group" aria-label="Fetch animation controls">
  <button class="dl-btn dl-btn-primary" aria-label="${playing ? 'Pause' : 'Play'}">${svgIcon(playing ? 'pause' : 'play')}</button>
  <button class="dl-btn" aria-label="Step back">${svgIcon('back')}</button>
  <button class="dl-btn" aria-label="Step forward">${svgIcon('fwd')}</button>
  <button class="dl-btn" aria-label="Reset">${svgIcon('reset')}</button>
  <button class="dl-btn dl-btn-text" aria-label="Speed 1×">1×</button>
  <span class="dl-step-count">Step ${step} of 4</span></div>`;

const tree = `<div class="dl-tree" role="tree" aria-label="AQA 7517">
  <div class="dl-node dl-root" role="treeitem" aria-expanded="true"><span class="dl-disclosure">${svgIcon('chevDown')}</span>AQA 7517</div>
  <ul role="group">
    ${['4.1 Fundamentals of programming', '4.2 Fundamentals of data structures', '4.3 Fundamentals of algorithms', '4.4 Theory of computation', '4.5 Fundamentals of data representation'].map((t) => `<li role="treeitem"><span class="dl-node">${t}</span></li>`).join('\n    ')}
    <li role="treeitem" aria-expanded="true"><span class="dl-node"><span class="dl-disclosure">${svgIcon('chevDown')}</span>4.6 Fundamentals of computer systems</span>
      <ul role="group">
        <li role="treeitem" aria-expanded="false"><span class="dl-node"><span class="dl-disclosure">${svgIcon('chevRight')}</span>4.6.1 Hardware and software</span></li>
        <li role="treeitem"><span class="dl-node">4.6.2 Classification of programming languages</span></li>
      </ul></li>
    <li role="treeitem"><button class="dl-node dl-link is-focus">4.7 Fundamentals of computer organisation and architecture${svgIcon('card', 'dl-icon dl-card-icon')}</button></li>
    ${['4.8 Consequences of uses of computing', '4.9 Fundamentals of communication and networking', '4.10 Fundamentals of databases', '4.11 Big Data', '4.12 Fundamentals of functional programming', '4.13 Systematic approach to problem solving', '4.14 Non-exam assessment'].map((t) => `<li role="treeitem"><span class="dl-node">${t}</span></li>`).join('\n    ')}
  </ul></div>`;

const table = `<div class="dl-table-wrap" role="region" aria-label="Comparison table" tabindex="0"><table class="dl-table">
  <thead><tr><th scope="col"></th><th scope="col">VNA</th><th scope="col">HA</th></tr></thead>
  <tbody><tr><th scope="row">Price</th><td>High</td><td>Low</td></tr><tr><th scope="row">Bottleneck</th><td>✓</td><td>✗</td></tr></tbody></table></div>`;

const card = (inner) => `<div class="dl-scrim"><div class="dl-card" role="dialog" aria-modal="true" aria-labelledby="t">
  <header class="dl-card-head"><h2 id="t">4.7 Fundamentals of computer organisation and architecture</h2><button class="dl-btn" aria-label="Close">${svgIcon('close')}</button></header>
  <div class="dl-card-body dl-prose">${inner}</div></div></div>`;

const startDiagram = diagram({ values: { PC: '0' }, title: 'Diagram of CPU and Main Memory' });
const midDiagram = diagram({
  values: { PC: '0', MAR: '0' }, title: 'Diagram of CPU and Main Memory, step 2 in progress',
  tokens: [{ label: '0', route: 'MAR>MM', f: 0.5 }, { label: 'read', route: 'CU>MM', f: 0.5 }],
});
const arrivalDiagram = diagram({ values: { PC: '0', MAR: '0', 'Main Memory': '0' }, highlight: ['Main Memory'], title: 'Diagram of CPU and Main Memory, step 2 arrived' });

const column = (theme) => `<section class="dl-theme-${theme} col" aria-label="${theme} theme">
  <h1 class="mock-h">${theme === 'light' ? 'Light' : 'Dark'}</h1>
  <h2 class="mock-h2">1 · Tree</h2><div class="frame">${tree}</div>
  <h2 class="mock-h2">2 · Card (open from node 4.7), with table and diagram</h2>
  ${card(`<p>Some content inside. The <em>stored program concept</em> means instructions and data share <strong>one main memory</strong>.</p>${table}
    <figure class="dl-figure">${startDiagram}${controls(false, 0).replace('Step 0 of 4', 'Ready · 4 steps')}<p class="dl-caption">Click the diagram or press Play to run the fetch.</p></figure>`)}
  <h2 class="mock-h2">3 · Bus diagram, mid-animation (step 2, half-way)</h2>
  <div class="frame"><figure class="dl-figure">${midDiagram}${controls(true, 2)}
  <p class="dl-caption" aria-live="polite">Step 2: 0 moves MAR → Main Memory; read is signalled CU → Main Memory</p></figure></div>
  <h2 class="mock-h2">4 · Same step, on arrival (highlight, badge updated)</h2>
  <div class="frame"><figure class="dl-figure">${arrivalDiagram}${controls(true, 2)}</figure></div>
</section>`;

writeFileSync(new URL('./index.html', import.meta.url), `<!doctype html>
<html lang="en" class="dl-theme-light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Dialect mock-ups (Gate 3)</title>
<link rel="stylesheet" href="../../../packages/core/styles/tokens.css"><link rel="stylesheet" href="mockups.css"></head>
<body><header class="mock-top"><p><strong>Dialect mock-ups</strong> for Gate 3 (WBS 1.2.7). Static: nothing here is interactive. Tree branch 4.6 is illustrative content; everything else is the AQA 7517 reference sample.</p></header>
<main class="cols">${column('light')}${column('dark')}</main></body></html>
`);
console.log('wrote docs/design/mockups/index.html');
