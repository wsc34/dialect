# Writing with Dialect

Dialect adds five things to ordinary Markdown: **trees**, **pages** that open as cards, styled **tables**, **diagrams** and **animations** that play on the diagrams. You write them in plain text, and the file still reads well without Dialect: on GitHub, in Obsidian, or as a plain text file.

This guide shows each with examples. The exact rules are in the formal grammars ([tree and page](spec/grammar-tree-page.md), [diagram](spec/grammar-diagram.md), [animation](spec/grammar-animation.md)), and every message the build can give is in the [diagnostics reference](spec/diagnostics.md). Live examples are in the [gallery](https://wsc34.github.io/dialect/).

To turn a file into a web page, see [Building pages](#building-pages) at the end.

## Contents

1. [Ordinary Markdown](#1-ordinary-markdown)
2. [Trees](#2-trees)
3. [Pages and cards](#3-pages-and-cards)
4. [Tables](#4-tables)
5. [Diagrams](#5-diagrams)
6. [Animations](#6-animations)
7. [Front matter](#7-front-matter)
8. [When something is wrong](#8-when-something-is-wrong)
9. [What readers get](#9-what-readers-get)
10. [Building pages](#building-pages)

## 1. Ordinary Markdown

Everything you already write works as before: CommonMark with GitHub's extensions (tables, ~~strikethrough~~, task lists, and links from bare `https://` and `www.` addresses). Raw HTML in your notes is shown as text, not run, unless the build is told otherwise (`--allow-html`, which keeps only safe tags).

Dialect's blocks are fenced code blocks (` ```tree `, ` ```diagram `, ` ```animation `) and `:::page` containers. Anything after the language name on a fence line is an attribute, `key=value`, with quotes for values that contain spaces:

````markdown
```diagram id=cpu title="Von Neumann CPU"
````

Put Dialect blocks at the top level of the document or inside a page, not inside a list or a quotation.

<sub>Requirements: FR-01, FR-03, FR-06.</sub>

## 2. Trees

A tree is a topic outline. The first line is the root; list items are its children, and indented items nest.

````markdown
```tree
Computer science
- 4.1 Fundamentals of programming
- 4.6 Fundamentals of computer systems
  - 4.6.1 Hardware and software
  - 4.6.2 Classification of programming languages
- 4.7 Computer organisation and architecture
```
````

Titles may use **bold**, *italic*, `code` and ~~strikethrough~~. Links and images in a title are shown as their text, so that a node stays one control. A document can have several trees.

**Two layouts.** By default a tree is drawn as a **chart**: one node in focus, its parent above, its children below, and a trail back to the root. Click a node to move the focus to it. Add `layout=outline` for a **collapsible list** instead; `open=` sets how many levels start expanded (`open=2` is the default, `open=all` expands everything).

````markdown
```tree layout=outline open=3
````

<sub>Requirements: FR-20, FR-21, FR-22, FR-25.</sub>

## 3. Pages and cards

A **page** holds more about one node of a tree. Write it as a `:::page` container whose title is the node's title:

````markdown
:::page 4.7 Computer organisation and architecture
The processor fetches, decodes and executes instructions.

| Part | Job |
|------|-----|
| PC   | Holds the address of the next instruction |
| MAR  | Holds the address being read or written |
:::
````

The node with that title becomes clickable, and opens the page as a **card** over the document. A page can hold anything: prose, tables, diagrams, animations, even other pages.

- **Matching.** Titles match when they are the same text, ignoring letter case, spacing and formatting. Numbering is part of the title: `4.7 Foo` and `Foo` do not match, and nothing is matched approximately.
- **Several nodes, one page.** Every node with the page's title opens it, in every tree.
- **Nesting.** To put a page inside a page, give the outer one a longer fence: `::::page` outside, `:::page` inside. A link to a page from inside a card opens it on top, with a Back button.
- **No matching node.** The page stays where you wrote it, as a section the reader can expand, and the build warns you, suggesting the nearest title.
- **Two pages, one title.** The first is used; the second stays where it was written, as a section, with an error. No text is lost.
- **Links to a card.** `#page=` followed by the page's slug opens it: the page above is `#page=4-7-computer-organisation-and-architecture`. The address bar updates when a card opens, and the browser's Back button closes it.

<sub>Requirements: FR-02, FR-10, FR-11, FR-12, FR-13, FR-30, FR-31, FR-32.</sub>

## 4. Tables

Tables are ordinary GitHub tables. Dialect styles them and makes them accessible: header cells get the right scope, a first column of labels is marked as row headers, and wide tables scroll sideways inside their own box instead of stretching the page.

<sub>Requirement: FR-40.</sub>

## 5. Diagrams

A diagram describes **structure**: which parts exist, what is inside what, and how they connect. Dialect lays it out for you.

````markdown
```diagram id=cpu title="A simple processor"
box CPU: CU, PC, MAR, MDR, CIR
box Main Memory
wire PC -> MAR
wire MDR -> CIR
bus address: MAR -> Main Memory
bus data: MDR <-> Main Memory
bus control: CU <-> Main Memory
```
````

- `box Name` declares a part. `box Name: A, B` declares a part that contains A and B.
- `wire A -> B` connects two parts. `->` is one way, `<->` both ways, and `A <- B` is the same as `B -> A`.
- `bus label: A -> B, C <-> D` draws a labelled bus: a rail along the bottom of the drawing, with the parts' connections dropping onto it.
- Names may contain spaces (`Main Memory`). Put a name in double quotes if it needs any of `: , ; " [ ] = #`, an arrow, or the word `via`: `box "Bus: I/O"`.
- `#` starts a comment.

**Attributes.** `id=` names the diagram, so an animation can play on it (a letter, then letters, digits, `_` or `-`). `title=` is its accessible name and caption. `layout=bus` is the default; `layout=flow` draws parts left to right with wires between them, for diagrams without buses, such as a network:

````markdown
```diagram id=net layout=flow title="Two routes from client to server"
box Client
box Router A
box Router B
box Server
wire Client <-> Router A
wire Router A <-> Router B
wire Router B <-> Server
```
````

Long names wrap or are cut short with "…"; the full name stays in the drawing's description and tooltip. Each diagram also comes with a **text description** listing its parts and connections, for screen readers and for readers who prefer text.

**Style.** Diagrams and tree charts come in two styles: **Classic** (the default) and **Blueprint**. Choose one for a document with `diagram-style:` in the [front matter](#7-front-matter), or for a whole build with `--diagram-style`.

**Reserved.** `name[index]` (addressed memory) and `at Name: row r, col c` (manual placement) are recognised but not yet supported; the build says so, and the rest of the diagram is drawn.

<sub>Requirements: FR-50, FR-51, FR-52, FR-55, FR-57, FR-58, FR-59.</sub>

## 6. Animations

An animation plays a sequence of steps on a diagram: values travel along the connections as small labelled tokens. Readers click the diagram (or Play) to run it, and can pause, step forwards and back, and restart.

````markdown
```animation for=cpu name="Fetch"
start: PC = 0
1: PC -> MAR
2: MAR -> Main Memory; "read": CU ~> Main Memory
3: "LDA 5": Main Memory -> MDR; set PC = 1
4: MDR -> CIR
```
````

- **`for=`** names the diagram it plays on (required). It must be in the same page as the diagram, or both outside every page.
- **`start:`** gives elements their first values. Anything not mentioned starts empty.
- **Steps** are numbered lines, `n: item; item; …`. An indented line continues the step above.
- **`A -> B`** moves a copy of A's value to B: a token travels the route, and B holds the value when it arrives (A keeps its own). Put a label first to send something else: `"LDA 5": Main Memory -> MDR`.
- **`A ~> B`** is a **signal**: a token travels, B is highlighted, but no value changes. Use it for control lines such as "read".
- **`via X`** forces the route through X, when there is more than one equally short way: `"200 OK": Server -> Client via Router C`.
- **`set X = v`**, **`clear X`**, **`highlight X`** and **`caption "…"`** change a value, empty an element, mark it for the step, or give the step its own caption.
- Values are text: `0`, `0x1F`, `LOAD`, or anything in quotes. `{ PC + 1 }` is reserved for computed values; for now its text is shown as it is.

**Timing.** All tokens of a step set off together and arrive together; then the step holds, and the next begins. Every item reads the values as they were at the start of the step, so `1: A -> B; B -> A` swaps two values in one step. `duration=` sets the travel time (default `900ms`) and `hold=` the pause after it (default `300ms`).

**Several animations** can play on one diagram (for example "Fetch" and "Execute"): each gets a tab with its own controls, named by `name=`. Each starts from its own `start:` values.

**Captions.** Each step has a caption, written with `caption` or made from its items ("Step 2: 0 moves MAR → Main Memory; read is signalled CU → Main Memory"). It is shown under the diagram and read out by screen readers as the step begins.

**Readers who prefer less motion** (the system's reduced-motion setting) see each step's values change at once, with a highlight, instead of travelling tokens. An animation pauses when it scrolls out of view or its card closes. Printed, it shows as its numbered list of steps.

<sub>Requirements: FR-14, FR-56, FR-60, FR-61, FR-62, FR-63, FR-64, FR-65, FR-66, FR-68, FR-69, FR-70, FR-72, FR-73.</sub>

## 7. Front matter

A block of `key: value` lines between `---` lines at the very top of the file. Dialect reads two keys and ignores every other one (so tools such as Obsidian can keep theirs):

```markdown
---
theme: dark
diagram-style: blueprint
---
```

- `theme: light` or `theme: dark` fixes the colour scheme. Without it, the page follows the reader's system setting.
- `diagram-style: classic` or `blueprint` chooses how diagrams and tree charts are drawn. It wins over the build's `--diagram-style`.

The colours, fonts and spacing are design tokens (`--dl-*` CSS custom properties); a site can change them in its own stylesheet. See [theming](theming.md).

<sub>Requirements: FR-90, FR-91, FR-94.</sub>

## 8. When something is wrong

A mistake never stops the build or blanks the page. The block that has it is shown as its source text, or as much of it as makes sense, and the rest of the document is built as usual. The build lists each problem with its place, a code and, where it can, a suggestion:

```text
notes.md:42:1 error DL0502 no diagram with id "cpu1"
  suggestion: did you mean "cpu"?
```

There are three levels. **Errors** mean something could not be shown as written; **warnings** mean it was shown, but probably not as you meant; **info** notes something worth knowing. The [diagnostics reference](spec/diagnostics.md) explains every code. Building with `--dev` also shows them at the top of the page.

<sub>Requirements: FR-15, FR-16, FR-18.</sub>

## 9. What readers get

- **Keyboard.** Everything works from the keyboard. In an outline: ↑ and ↓ move, → and ← open and close, Home and End jump, Enter or Space opens a card. In a chart: the arrow keys move among the nodes shown, Home and End jump, typing a title's first letters finds it, and Enter or Space moves the focus to a node or opens its card. Esc closes a card, and focus returns to where it was.
- **Screen readers.** Trees are announced as trees, with each item's level and state; cards as dialogs; diagrams as images with a name and a full text description; animation steps are read out as they play.
- **Phones.** From 320 px wide, everything fits. Below 640 px a card is a full-height sheet that can be swiped down to close, and every control is at least 44 px.
- **Cards** keep prose to a readable width, let diagrams grow to 960 px, and scroll their body while the title and Close stay in view.
- **Speed.** Cards, diagrams and animations are built only when needed: a card when it is first opened, a diagram when it comes near the screen.
- **Without JavaScript**, nothing is lost: trees are complete nested lists, pages are sections the tree links to, diagrams are drawn, and animations are their lists of steps.
- **Printed**, the same: every page as a section, every tree expanded, every animation as its steps.
- **Without Dialect** (on GitHub or in Obsidian), the file reads as a normal Markdown document, with Dialect's blocks as code blocks.

<sub>Requirements: FR-04, FR-23, FR-24, FR-33, FR-34, FR-35, FR-92, FR-93.</sub>

## Building pages

The command-line tool turns a file or a folder into web pages ([CLI reference](../packages/cli/README.md)):

```bash
dialect build notes.md                    # notes.html: one self-contained file
dialect build notes/ --site -o site/      # a static site: one page per .md file
dialect build notes.md --watch            # rebuild on every save, with a live preview
```

A single file has everything inlined (the runtime, styles and fonts) and a strict Content Security Policy; it works offline and from a USB stick. A site shares one copy of the runtime between its pages, and its links between `.md` files point at the pages.

To use Dialect inside your own Markdown pipeline instead, there are plugins for [markdown-it](../packages/markdown-it/README.md) and [remark](../packages/remark/README.md), and the [API reference](api.md) describes the core.

<sub>Requirements: FR-80, FR-81, FR-84, FR-85, FR-87, FR-88.</sub>
