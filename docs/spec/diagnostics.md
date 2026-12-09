# Diagnostics catalogue

Status: **draft for Gate 3** (WBS 1.2.4). Covers FR-15 to FR-18.

Every diagnostic has these fields:

- a **code** (`DLggnn`, where `gg` is the group);
- a **severity**: `error`, `warning` or `info`;
- a **location**: file, line and column;
- a **message**;
- an optional **suggestion**;
- optional **related locations**, such as the first of two duplicates.

Codes are stable. Once released, a code is never reused for a different problem; a retired code stays listed as retired.

**CLI format** (FR-16):

```
notes.md:42:7 error DL0402 unknown element "MAR2" in wire
  suggestion: did you mean "MAR"?
```

Messages mark author text as `code`. The plain-text form shows these marks as double quotes. Control characters, DEL, C1 characters and bidirectional overrides in author text are printed as `\u{…}`, so a crafted name cannot send escape sequences to a terminal. Output is sorted by position, then by code.

**Severity and exit codes:**

- An **error** means some content is wrong and was dropped or shown as source. With `--strict`, any error gives a non-zero exit code.
- A **warning** means Dialect guessed what the author meant.
- **Info** reports something valid that the author may want to know.
- Production output never contains diagnostics (FR-17).

**Suggestions** use the Levenshtein distance between name keys or title keys. A suggestion is offered only when the distance is ≤ 40 % of the key's length.

## Groups

| Group | Area | Spec |
|-------|------|------|
| DL01xx | Document, fence attributes, front matter, directive fences | `grammar-tree-page.md` §1, §2, §4.1 |
| DL02xx | Tree | `grammar-tree-page.md` §3 |
| DL03xx | Pages and title linking | `grammar-tree-page.md` §4 |
| DL04xx | Diagram | `grammar-diagram.md` |
| DL05xx | Animation syntax and binding | `grammar-animation.md` §2 |
| DL06xx | Routing and state | `grammar-animation.md` §2.3–2.5 |
| DL09xx | Internal | — |

## Catalogue

| Code | Severity | Message (template) | Example input | What still renders |
|------|----------|--------------------|---------------|--------------------|
| DL0101 | warning | unknown attribute `{key}` for `{language}` | ` ```diagram colour=red ` | The block; the attribute is ignored |
| DL0102 | warning | invalid value `{value}` for `{key}`: {rule}; using `{default}` | ` ```tree open=lots ` | The block, with the default |
| DL0103 | warning | attribute `{key}` given twice; using the first | ` ```animation for=cpu for=gpu ` | The block, with the first value |
| DL0104 | warning | front matter is malformed and was ignored, or never closed (then the `---` is treated as Markdown); also a front-matter key with no value | `---` with no closing `---`; `theme:` | The document, with no front matter (or without that key) |
| DL0105 | info | theme `{name}` is reserved for future presets; ignored | `theme: ocean` | The default theme |
| DL0106 | error | `:::page` is never closed | a page with no `:::` | The page, up to the end of its container |
| DL0107 | warning | closing fence with nothing to close | a lone `:::` | The line, as text |
| DL0108 | warning | closing fence has {n} colons; expected {m} | `::::page A` … `:::::` | The page, closed at that line |
| DL0109 | warning | code fence is never closed, so it runs to the end of the document | ` ```js ` with no closing fence | Everything after it, as code (CommonMark) |
| DL0110 | info | diagram style `{name}` is not known; using `classic` | `diagram-style: neon` | Diagrams and tree charts in the classic style (D-120) |
| DL0201 | warning | tree is empty | an empty ` ```tree ` | Nothing |
| DL0202 | warning | the first line is the root; its list marker was ignored | `- AQA 7517` as the first line | The tree |
| DL0203 | warning | line is not a list item; treated as a sibling of the previous item | `See also` with no marker | The line, as a node |
| DL0204 | warning | inconsistent indentation; placed under `{parent}` | indents 0, 4, 2 | The node, under the nearest shallower item |
| DL0205 | warning | empty list item ignored | `- ` | The rest of the tree |
| DL0301 | error | `:::page` has no title | `:::page` | The content, as a section headed "Untitled page" |
| DL0302 | error | duplicate page title `{title}` (first defined at {line}) | two `:::page 4.7 …` | The first as a card; the second inline |
| DL0303 | warning | no tree node titled `{title}` | `:::page 4.7 Fundementals…` | The page, inline and collapsible. Suggestion: the nearest node title |
| DL0304 | info | `{title}` appears {n} times in this tree; all open the same page | two `- Registers` nodes | The tree |
| DL0305 | info | link in a tree title shown as plain text | `- [4.2 Data](https://…)` | The node, with the link text |
| DL0306 | warning | invisible bidirectional control characters in a title were removed (A1-16) | `- abc` + U+202E + `fed` | The title without them |
| DL0401 | error | unknown keyword `{word}` | `buss data: …` | The rest of the diagram. Suggestion: `box`, `wire` or `bus` |
| DL0402 | error | unknown element `{name}` in {wire\|bus} | `wire PC -> MAR2` | The diagram without that connection. Suggestion: the nearest name |
| DL0403 | warning | diagram declares no elements | an empty ` ```diagram ` | Nothing |
| DL0404 | error | `{name}` is already inside `{parent}` | `box ALU: PC` after `box CPU: PC` | The first placement |
| DL0405 | error | containment cycle: {cycle} | `box A: B` and `box B: A` | Without the closing edge |
| DL0406 | warning | `{name}` is connected to itself; ignored | `wire PC -> PC` | The diagram |
| DL0407 | warning | repeated wire between `{a}` and `{b}`; using the first | two `wire PC -> MAR` | The first wire |
| DL0408 | info | layout `{layout}` is not supported yet; using `bus` | ` ```diagram layout=grid ` | The bus layout |
| DL0409 | info | manual placement is not supported yet; ignored | `at PC: row 1, col 2` | The diagram |
| DL0410 | info | addressed memory is not supported yet; treated as `{name}` | `Main Memory[0]` | The element |
| DL0411 | warning | {n} elements; the layout may be crowded (more than 40) | a 50-element diagram | The diagram |
| DL0412 | error | duplicate diagram id `{id}` (first at {line}) | two `id=cpu` | Both diagrams; animations attach to the first |
| DL0413 | warning | buses are drawn as wires in `layout=flow` | `bus data: …` with `layout=flow` | The diagram |
| DL0414 | error | line not understood: expected {what} | `wire PC MAR` | The rest of the diagram (the line is ignored) |
| DL0415 | info | containers are not drawn in `layout=flow`; the diagram is shown as a list | `box CPU: PC, MAR` with `layout=flow` | The diagram, as its element and connection lists (D-091) |
| DL0501 | error | animation has no `for=` | ` ```animation ` | The block, as its source text |
| DL0502 | error | no diagram with id `{id}` | ` ```animation for=cpus ` | The block, as its source text. Suggestion: the nearest id |
| DL0503 | error | unknown element `{name}` | `1: PC -> MRA` | The step without that item. Suggestion: the nearest name |
| DL0504 | warning | write transfers left to right; read as `{from} -> {to}` | `1: MAR <- PC` | The transfer, reversed |
| DL0505 | warning | step {n} is missing | steps 1, 3 | The steps, in written order |
| DL0506 | warning | step {n} is out of order or repeated | steps 1, 2, 2 | The steps, in written order |
| DL0507 | warning | step {n} has more than one caption; using the first | two `caption` items | The first caption |
| DL0508 | info | step {n} is empty; it pauses for one step | `5:` | A pause |
| DL0509 | warning | `start:` after a step; applied to the start state | `start:` after `1:` | The animation |
| DL0510 | info | computed values are not supported yet; shown as `{text}` | `set PC = { PC + 1 }` | The label `PC + 1` |
| DL0511 | error | line not understood | `then PC -> MAR` | The rest of the animation |
| DL0512 | warning | continuation line before any step; treated as step 1 | an indented first line | The item, in step 1 |
| DL0513 | warning | animation and diagram `{id}` are not in the same page; it is shown as a step list | an animation in `:::page` for a diagram outside it, or the reverse | The animation's step list, with values; no player (A5-01) |
| DL0601 | error | no route from `{from}` to `{to}` | `1: PC -> CIR` with no connecting path | The step without that item |
| DL0602 | error | {n} equally short routes from `{from}` to `{to}`: {routes}; add `via` | `Client -> Server` in the network sample | The transfer, on the first route |
| DL0603 | error | `{connection}` only goes `{a} → {b}` | `Main Memory -> MAR` over the address bus | The step without that item |
| DL0604 | error | `{via}` is not on any route from `{from}` to `{to}`; `via` ignored | `PC -> MAR via CIR` | The transfer, on the shortest route |
| DL0605 | warning | `{from}` is empty; token shown as `?` | `1: MAR -> MDR` with MAR empty | The token; the destination is unchanged |
| DL0606 | info | {n} values arrive at `{to}` in step {s}; it holds `{value}` (first listed) | reference sample step 2 | The step |
| DL0607 | info | `{action}` overrides the transfer into `{to}` in step {s} | `set MAR = 5; PC -> MAR` | The step |
| DL0901 | error | internal error while processing this block; please report it | (a Dialect bug) | The block, as its source text |
| DL0902 | info | the Markdown was rendered in pieces; links to reference definitions in other pieces may not resolve | an unclosed HTML comment (with `html: true`), or a plugin that rewrites paragraphs | The document; prose rendered one piece at a time (`proseFallback`) |

DL0901 exists so that a bug in Dialect also falls back to source instead of crashing the build (FR-18). Every DL0901 found in testing is a defect.

Where it applies: a bug while parsing or rendering one block shows **that block** as source; a bug in the link pass keeps all content without page links; a bug in the scanner shows the **whole document** as plain Markdown. Errors thrown by the host's own Markdown engine are passed on unchanged, because they are not Dialect's to hide.

**Spans** always lie inside the document. A diagnostic about a missing token at the end of a line points at the line's last character.
