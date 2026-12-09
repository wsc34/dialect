# Grammar: `diagram`

Status: **draft for Gate 3** (WBS 1.2.2). Covers FR-50, FR-51, FR-53, FR-54, FR-57.
Notation and shared terminals: see `grammar-tree-page.md`.

A diagram describes **structure, not drawing**: which elements exist, what contains what, and how they connect. A layout template draws it.

## 1. Lines

```ebnf
diagram-block = { diagram-line } ;
diagram-line  = ws , [ statement ] , ws , [ comment ] , eol ;
comment       = "#" , { any-char } ;                 (* "#" starts a comment only outside quotes *)
statement     = box-stmt | wire-stmt | bus-stmt | at-stmt ;

box-stmt      = kw-box , ws1 , name , [ ws , ":" , ws , name-list ] ;
name-list     = name , { ws , "," , ws , name } , [ ws , "," ] ;

wire-stmt     = kw-wire , ws1 , endpoint , ws , arrow , ws , endpoint ;

bus-stmt      = kw-bus , ws1 , bus-label , ws , ":" , ws , bus-link , { ws , "," , ws , bus-link } ;
bus-label     = name ;
bus-link      = endpoint , ws , arrow , ws , endpoint ;

at-stmt       = kw-at , ws1 , name , ws , ":" , ws , "row" , ws1 , integer , ws , "," , ws , "col" , ws1 , integer ;   (* reserved *)

endpoint      = name , [ "[" , ws , integer , ws , "]" ] ;                    (* index reserved *)
arrow         = "->" | "<-" | "<->" ;

kw-box        = ? "box", any letter case ? ;
kw-wire       = ? "wire", any letter case ? ;
kw-bus        = ? "bus", any letter case ? ;
kw-at         = ? "at", any letter case ? ;
```

### Names

```ebnf
name          = bare-name | dq-string ;
bare-name     = word , { " " , { " " } , word } ;
word          = name-char , { name-char } ;
name-char     = ? any character except whitespace and : , ; " [ ] = # < > ~ ?
              | ? "-" or "<" or ">" or "~" when they do not form an arrow token ? ;
```

- **Bare names.** A bare name is one or more words separated by spaces: `Main Memory`, `Router A`, `4-bit adder`.
- **Quoted names.** Names that need any of `: , ; " [ ] = #`, contain an arrow token (`->`, `<-`, `<->`, `~>`), or use the word `via` must be quoted, e.g. `"Bus: I/O"`. In quotes, `\"` and `\\` are escapes. A name is one line of text: a line or paragraph separator in it (U+2028, U+2029, U+0085) becomes a space (WBS 8.2.1).
- **Names are not Markdown.** They render as plain text.
- **Identity.** Two names refer to the same element when their **name keys** match: NFC, trimmed, whitespace collapsed, lower-cased (as for titles, without the Markdown stripping). The display text is the spelling at the first declaration.

## 2. Meaning

### 2.1 Elements and containment

- **Declaring elements.** `box X` declares element X. `box X: a, b, c` declares X and makes a, b and c its children, declaring them if needed. An element with children is drawn as a container region; one without is drawn as a component.
- **Nesting.** Boxes nest by naming a child in its own `box` line:

  ```
  box CPU: Control Unit, Registers, ALU
  box Registers: PC, MAR, MDR, CIR
  ```

- **Repeated boxes.** Repeating `box X: …` **adds** children to X. This lets long lists span lines, and gives no diagnostic.
- **One parent.** An element has at most one parent. Naming it as a child of a second box gives **DL0404** (error); the second placement is ignored.
- **Cycles.** Containment cycles (`box A: B`, `box B: A`) give **DL0405** (error); the edge that closes the cycle is ignored.
- **Values.** Any element can hold a value, containers included. Values are shown as badges (FR-56) and set by animations.

### 2.2 Connections

- **Wires.** `wire A -> B` is an internal point-to-point connection. It is drawn as a direct line, never on a bus rail.
- **Buses.** `bus <label>: A -> B` is a **bus**: a first-class element with a label, drawn on a rail.
  - Every line with the same bus label (by name key) adds links to **the same bus**:

    ```
    bus data: MDR <-> Main Memory
    bus data: I/O Controller <-> Main Memory
    ```

  - Several links can also share one line, separated by commas.
  - The rail order is the order in which bus labels **first appear**.
  - A bus's taps are the distinct elements in its links.
- **Directions.**
  - `A -> B` allows movement from A to B only.
  - `A <- B` is the same as `B -> A`.
  - `A <-> B` allows both directions.

  Routing follows declared directions only (D-025).
- **Containers as endpoints.** A connection to a container attaches to the container's outline.
- **Undeclared names.** A connection naming an undeclared element gives **DL0402** (error, with the nearest declared name as a suggestion). The connection is dropped.
- **Self-connections.** A connection from an element to itself gives **DL0406** (warning) and is dropped.
- **Repeated wires.** A wire repeated between the same pair of elements, in either direction, gives **DL0407** (warning). The first one is kept. Two buses may link the same pair: they are different routes.
- **Empty buses.** A bus whose links were all dropped is not drawn; its label keeps no rail.

### 2.3 Reserved syntax

These parse now, so adding them later is not a breaking change (FR-54, FR-57).

| Syntax | Now | Later |
|--------|-----|-------|
| `layout=tree`, `layout=grid` | **DL0408** (info: not yet supported); drawn with `bus` | Further templates |
| `at <name>: row 1, col 2` | **DL0409** (info: not yet supported); ignored | Manual placement |
| `Main Memory[0]` in an endpoint | **DL0410** (info: addressed memory not yet supported); treated as `Main Memory` | Memory with addresses |

### 2.4 Fence attributes

| Key | Values | Default | Notes |
|-----|--------|---------|-------|
| `id` | A letter, then letters, digits, `_` or `-` | none | Needed only to attach animations (AS-8). Ids are case-sensitive and unique per document; a duplicate gives **DL0412** (error), and the first wins. |
| `layout` | `bus`, `flow` (reserved: `tree`, `grid`) | `bus` | Any other value: DL0102. |
| `title` | Any string | generated | The accessible name. Without it: "Diagram of " followed by the top-level element names, e.g. "Diagram of CPU and Main Memory". |

### 2.5 Other diagnostics

| Code | Severity | When |
|------|----------|------|
| DL0401 | error | A line starts with an unknown keyword (suggests `box`, `wire` or `bus`); the line is ignored |
| DL0403 | warning | The diagram declares no elements; it renders nothing |
| DL0411 | warning | More than 40 elements; the layout may be crowded |
| DL0413 | warning | A bus in a `layout=flow` diagram; it is drawn as a wire |
| DL0414 | error | A line starts with a keyword but does not follow its grammar (e.g. `wire PC MAR`, an unterminated quote); the line is ignored |
| DL0415 | info | A `layout=flow` diagram with containers; the flow template draws flat diagrams, so it is shown as its lists (D-091) |

A broken line never stops the rest of the diagram from rendering (FR-18).

## 3. Examples

### Valid: the reference sample

```
box CPU: CU, PC, MAR, MDR, CIR
box Main Memory
wire PC -> MAR
wire MDR -> CIR
bus address: MAR -> Main Memory
bus data: MDR <-> Main Memory
bus control: CU <-> Main Memory
```

This gives 7 elements (CPU, CU, PC, MAR, MDR, CIR, Main Memory), 2 wires and 3 buses. The rails are drawn in the order address, data, control. MAR taps the address bus; MDR the data bus; CU the control bus; Main Memory taps all three.

### Valid: two routes (network sample)

```
box Client
box Router A
box Router B
box Router C
box Server
wire Client <-> Router A
wire Router A <-> Router B
wire Router A <-> Router C
wire Router B <-> Server   # two equally short routes from Client to Server:
wire Router C <-> Server   # transfers need "via Router B" or "via Router C"
```

### Invalid

| Input | Result |
|-------|--------|
| `wire PC -> MAR2` (no `MAR2` declared) | DL0402: unknown element `MAR2`; did you mean `MAR`? The wire is dropped. |
| `box ALU: PC` after `box CPU: PC` | DL0404: `PC` is already inside `CPU`. |
| `wire PC -> PC` | DL0406. Dropped. |
| `buss data: MDR <-> Main Memory` | DL0401: unknown keyword `buss`; did you mean `bus`? |
| `box Bus: I/O` | Parses as box `Bus` with child `I/O`. To name an element `Bus: I/O`, quote it: `box "Bus: I/O"`. |
| `wire Main Memory[0] -> MDR` | DL0410 (info). Treated as `Main Memory -> MDR`. |
| `at PC: row 1, col 2` | DL0409 (info). Ignored. |

## 4. Degradation

Without the library, the block shows as a code block. Its lines read as a plain description of the structure ("box CPU: CU, PC, …", "bus address: MAR -> Main Memory").
