# Build Prompt: Dialect Markdown Extension

You are the lead engineer on a new open-source library named **Dialect** (name confirmed in Phase 0, see decision log D-001). It extends Markdown so that notes written in an easy, readable code form compile into interactive web elements: collapsible trees, pop-out content cards, tables, structured diagrams and click-to-play animations.

Run this as a properly managed project, not a one-shot code dump. Work through the phases below in order, stopping at each **gate** for my approval. Do not write production code until Phase 0 and Phase 1 are approved.

---

## 1. Decisions already locked (do not reopen without raising it explicitly)

**Form of the product**
- It is a **Markdown extension**, not a standalone language. Markdown handles prose, headings, lists, links and tables (GFM).
- New features live in two kinds of block:
  - **Container directives** that hold ordinary Markdown inside, e.g. `:::page <title>` … `:::` (remark-directive / markdown-it-container style).
  - **Fenced code blocks with their own mini-language**, e.g. ` ```tree `, ` ```diagram `, ` ```animation ` (Mermaid style).
- **Graceful degradation is a hard requirement:** a source file must still read sensibly as plain Markdown in Obsidian or on GitHub without the library.

**Architecture**
- A **core TypeScript library** that is independent of any host: parse → AST → document-level link/resolve pass → render.
- **Thin adapters** on top: a markdown-it and/or remark plugin, a CLI that converts `.md` → `.html`, and (later) an Obsidian plugin. The core must never import an adapter.
- A **document-level link pass** runs before rendering. It:
  - matches each `:::page` to a tree node by exact title;
  - attaches each animation to its diagram via `for=<diagram id>`;
  - emits clear **diagnostics** (file, line, message, suggestion) for broken links, duplicate titles, unknown ids and ambiguous routes.

**Tree**
- An outline becomes a tree with the first line as the root and list items as children (nested lists allowed).
- Nodes are **plain, non-interactive** by default. A node becomes **clickable only when a `:::page` with a matching title exists**. Clicking it opens that page as a card / floating window.

**Diagram**
- The diagram language describes **structure, not drawing**. Primitives:
  - `box` (containment, e.g. components inside the CPU);
  - `wire` (internal point-to-point connection);
  - `bus` as a **first-class element**, separate from wires.
- Drawing is done by **layout templates**. The **bus template** is required for the MVP: buses are drawn as parallel horizontal rails along the bottom, in the order declared, with direction arrowheads and labels; each component drops a vertical tap onto the buses it connects to.
- Plan for further templates (tree, flow/pipeline, grid) plus an escape hatch for manual placement (e.g. `at: row 1, col 2`).

**Animation (state model, locked)**
- Each diagram element can **hold a value**, and an animation is a sequence of **steps that change state**.
- A step is a set of **transfers** plus optional non-moving **actions**.
  - Transfer = `from`, `to`, optional `via` (only needed when more than one route exists; otherwise use the shortest path through the diagram's connections), optional `what` (the label that moves; it defaults to the source's current value).
  - **On arrival, the destination holds the value.**
  - Actions: `set`, `highlight`, `clear`, `caption`.
- **Timing rule:** all transfers in a step start together, and the step has a fixed duration. Each token's speed = route length ÷ step duration, so **everything in a step arrives at the same time**. The next step starts only when every token has arrived.
- Playback is triggered by clicking the diagram. Also provide accessible controls: play/pause, step forward/back, replay.
- **Values are typed labels for now.** The data model must allow a value to become a computed expression later (e.g. `PC + 1`) without changing the renderer or the animation engine. Do not build the expression evaluator now.

**Performance**
- Build each card, diagram and animation lazily, when it is first opened or scrolled into view, not on page load.
- Pause animations that are off-screen or in a closed card.
- Precompute animation timelines at build time where possible, so the browser only replays them.

**Rendering approach (suggested; confirm or replace via an ADR)**
- Use SVG for diagrams. Each connection is an SVG path, and a route is several paths joined together.
- Move tokens with CSS `offset-path` or the Web Animations API, grouping each step's animations under a shared start time.
- Consider Web Components (custom elements) so output embeds anywhere and upgrades lazily.

**Draft syntax.** Formalise it, and propose changes if needed, but keep it readable as plain Markdown:

````markdown
```tree
AQA 7517
- 4.1 Fundamentals of programming
- 4.2 Fundamentals of data structures
- 4.3 Fundamentals of algorithms
- 4.4 Theory of computation
- 4.5 Fundamentals of data representation
- 4.6 Fundamentals of computer systems
- 4.7 Fundamentals of computer organisation and architecture
- 4.8 Consequences of uses of computing
- 4.9 Fundamentals of communication and networking
- 4.10 Fundamentals of databases
- 4.11 Big Data
- 4.12 Fundamentals of functional programming
- 4.13 Systematic approach to problem solving
- 4.14 Non-exam assessment
```

:::page 4.7 Fundamentals of computer organisation and architecture
Some content inside.

|            | VNA  | HA  |
|------------|------|-----|
| Price      | High | Low |
| Bottleneck | ✓    | ✗   |

```diagram id=cpu
box CPU: CU, PC, MAR, MDR, CIR
box Main Memory
wire PC -> MAR
wire MDR -> CIR
bus address: MAR -> Main Memory
bus data: MDR <-> Main Memory
bus control: CU <-> Main Memory
```

```animation for=cpu
start: PC = 0
1: PC -> MAR
2: MAR -> Main Memory; "read": CU -> Main Memory
3: "inst": Main Memory -> MDR
4: MDR -> CIR
```
:::
````

Expected behaviour of this sample:
- Only node 4.7 is clickable. Clicking it opens a card showing the text, the table and the CPU diagram.
- Clicking the diagram plays the fetch animation. In step 2, "0" and "read" set off together and arrive together.
- After each step, the destination displays its new value.

---

## 2. Phase 0: Clarify requirements (GATE 1)

Before planning, ask me your clarifying questions **in one batch**, grouped by theme, each with your recommended default so I can just accept it. Cover at least:

- **Targets:** static website, Obsidian, single self-contained HTML file, or all of these? Must output work offline (no CDN)?
- **Syntax edge cases:**
  - multiple trees per document;
  - pages nested inside pages;
  - pages linked from a node deeper than one level;
  - duplicate titles;
  - how strictly titles must match (case, whitespace, numbering);
  - memory with addresses (e.g. `Main Memory[0]`) in the MVP or later.
- **Card behaviour:** modal vs floating/draggable window; several cards open at once; deep-linking via URL hash; behaviour on mobile and touch.
- **Animation:** default step duration; auto-play vs one step per click; replay and reset behaviour; captions per step.
- **Accessibility target** (suggest WCAG 2.2 AA), browser support, dark mode, print/PDF fallback.
- **Theming:** should authors customise colours and fonts, and how?
- Licence, package name, dependency policy (keep the runtime small), and hosting for the demo site.

Then produce `docs/requirements.md` containing:
- Functional requirements with IDs (FR-xx), prioritised with **MoSCoW**.
- Non-functional requirements (NFR-xx): performance budgets, accessibility, security, bundle size, browser support.
- **Acceptance criteria** for each requirement, written so they can be tested.
- Assumptions, constraints, out-of-scope items, and open questions.

**Stop and wait for my approval.**

---

## 3. Phase 1: Plan (GATE 2)

Produce:
1. **Work Breakdown Structure** (`docs/wbs.md`):
   - hierarchical and numbered (1.0, 1.1, 1.1.1 …), down to work packages of about half a day to two days;
   - each package has a deliverable, an owner role, acceptance criteria, an effort estimate and dependencies.
2. **WBS dictionary**: one short entry per work package.
3. **Milestones and critical path.** Suggested milestones (adjust if you have reason to):
   - M1 core parser, AST and link pass, with diagnostics;
   - M2 tree and page cards;
   - M3 tables and design system;
   - M4 diagram language and bus layout;
   - M5 animation engine;
   - M6 adapters, CLI and demo site;
   - M7 hardening and release.
4. **Risk register** (`docs/risks.md`): each risk with likelihood, impact, mitigation and trigger. Include at least: bus-layout complexity, route ambiguity, animation timing drift, accessibility of animated diagrams, XSS through author content, and scope creep towards a full simulator.
5. **Definition of Done** that applies to every work package. Include tests passing, types clean, docs updated, accessibility checked and a demo sample added.
6. **Traceability matrix:** requirement → work package → test.

**Stop and wait for my approval.**

---

## 4. Phase 2: Design and specification (GATE 3)

- **Formal grammar** for each mini-language (EBNF or a parser-generator grammar), with valid and invalid examples.
- **AST schema** as TypeScript types, including the value/state model, so that computed values can be added later without breaking changes.
- **Architecture Decision Records** (`docs/adr/NNN-title.md`) for at least: parser approach, rendering technology (SVG + Web Components or an alternative), layout engine for buses, animation technology, and the adapters supported first.
- **Design system** (see section 6) as tokens and a short visual spec, with mock-ups of the tree, a card, a table, the bus diagram and a mid-animation frame.

**Stop and wait for my approval.**

---

## 5. Phase 3: Build iteratively

- Build milestone by milestone, one work package at a time, as vertical slices that work end to end.
- Commit per work package, with a message referencing its WBS ID.
- Write tests alongside the code:
  - **unit tests** (parser, link pass, routing, timing maths);
  - **snapshot tests** (AST and HTML output);
  - **browser tests** with Playwright (click a node → card opens; click the diagram → tokens arrive together);
  - **visual regression** screenshots.
- Keep `docs/decision-log.md` and `CHANGELOG.md` up to date.
- At the end of each milestone, give me:
  - a short status report covering completed packages, variance from estimates, risks that have changed, and the next milestone;
  - the updated demo page;
  - the audit results for that milestone (section 7).
- Never mark a package done with failing tests or open high-severity audit findings.

---

## 6. Aesthetic quality

The output should look deliberately designed, not like a default template.

- **Design tokens:** colour (light and dark, contrast-checked), type scale, spacing, radius, elevation and motion (durations, easing).
- **Typography:** an intentional pairing for prose and labels, and a monospace face for values moving on diagrams.
- **Diagrams:**
  - consistent stroke weights;
  - the CPU and other containers drawn as clear outlined regions;
  - buses visually distinct from internal wires;
  - readable labels;
  - arrowheads that scale cleanly.
- **Moving tokens:** small labelled pills that are clearly readable while in motion. Highlight the destination briefly on arrival.
- **Cards:** a smooth open/close transition from the clicked node, a visible close control, and a sensible max width and scroll behaviour.
- **Motion:** purposeful and calm. Respect `prefers-reduced-motion` by replacing movement with step-by-step state changes.
- **Responsive:** must work on a phone screen. Trees should collapse or scroll gracefully.
- Show screenshots of each component in light and dark mode at the M3, M4 and M5 gates, and explain the design choices in a few lines.

---

## 7. Auditing (at every milestone gate, and in full before release)

Where you can, run each audit as a **fresh, independent pass against the requirements**, not as a review of your own reasoning. If you can start a separate agent with no build context, use it for this. Produce `docs/audits/M<n>-audit.md` with each finding, its severity (critical/high/medium/low), evidence and fix status.

- **Requirements conformance:** every Must/Should requirement traced to a passing test.
- **Code quality:**
  - strict TypeScript and linting;
  - no dead code;
  - small modules with clear boundaries;
  - the core does not depend on any adapter.
- **Security:**
  - author content sanitised (no XSS through labels, titles or attributes);
  - no `eval` or `new Function`;
  - output works under a strict Content-Security-Policy;
  - `npm audit` clean, and dependency licences checked.
- **Accessibility:**
  - axe-core clean;
  - full keyboard operation (tree navigation, card focus trapping and return, animation controls);
  - text alternatives for diagrams;
  - a live-region text description of each animation step;
  - colour contrast and reduced-motion behaviour verified.
- **Performance:**
  - stress test with one document of 300 tree nodes, 60 pages, 30 diagrams and 30 animations;
  - report initial load time, time to open a card, frame rate during animation and bundle size against the NFR budgets;
  - confirm lazy building and off-screen pausing actually happen.
- **Robustness:** malformed input produces helpful diagnostics, never a crash or a blank page.

---

## 8. Sample web elements for testing

Build a **demo gallery** (`demo/index.html`, built by the CLI). Each sample shows its Markdown source next to the rendered output. Include:

1. **The AQA 7517 sample above.** Full tree, node 4.7 clickable, fetch animation.
2. **Fetch–decode–execute extended:** add decode and execute steps, reusing the same diagram, to prove the animations are reusable.
3. **Network packet:** a packet hops client → router → router → server, with a `via` needed where two routes exist.
4. **Bubble sort swap:** two values swap places in one step and arrive together, proving the primitives work beyond CPU diagrams.
5. **Pipeline/flow template:** a simple left-to-right process.
6. **Edge cases:**
   - a page with no matching node (diagnostic shown);
   - duplicate titles;
   - `for=` pointing at a missing id;
   - an ambiguous route without `via`;
   - an empty step;
   - very long labels;
   - a deep tree (5+ levels);
   - a document viewed with the library disabled, to show it degrades gracefully.

Each sample doubles as an automated Playwright test fixture.

---

## 9. Repository layout (proposed)

```
/packages/core          parser, AST, link pass, layout, animation engine, renderer
/packages/markdown-it   adapter
/packages/remark        adapter (if approved)
/packages/cli           md -> html
/demo                   sample gallery and fixtures
/docs                   requirements, wbs, risks, adr/, audits/, decision-log, syntax guide
```

## 10. Working rules

- Ask rather than guess on anything that would be expensive to change later. Record every decision in the decision log.
- Keep me informed at each gate with concise summaries. I will review the demo page more than the code.
- Prefer a small, dependency-light runtime. Justify every runtime dependency in an ADR.
- If any locked decision in section 1 turns out to be unworkable, stop and explain why with evidence before changing it.

**Start now with Phase 0: send me your clarifying questions.**
