# Grammar: `animation`

Status: **approved at Gate 3; implemented in M5** (WBS 1.2.3, 6.1.x; updated at the M5 gate). Covers FR-60 to FR-68 and FR-72, and resolves OQ-1 with a recommendation (section 4).
Notation and shared terminals: see `grammar-tree-page.md`. Element names: see `grammar-diagram.md` §1.

An animation is a sequence of **steps** that change the **state** of a diagram. The state is the value each element holds.

## 1. Lines

```ebnf
animation-block = { anim-line } ;
anim-line       = ( start-line | step-line | cont-line | blank-or-comment ) , eol ;
blank-or-comment= ws , [ comment ] ;

start-line      = ws , kw-start , ws , ":" , ws , assignment , { ws , "," , ws , assignment } , ws , [ comment ] ;
step-line       = step-number , ws , ":" , ws , [ item-list ] , ws , [ comment ] ;     (* starts at column 1 *)
cont-line       = ws1 , item-list , ws , [ comment ] ;                                 (* indented: continues the previous step *)
step-number     = integer ;

item-list       = item , { ws , ";" , ws , item } , [ ws , ";" ] ;
item            = transfer | signal | action ;

transfer        = [ what , ws , ":" , ws ] , endpoint , ws , move-arrow , ws , endpoint , [ via ] ;
signal          = [ what , ws , ":" , ws ] , endpoint , ws , "~>" , ws , endpoint , [ via ] ;
move-arrow      = "->" | "<-" ;                     (* "<-" is accepted with DL0504 *)
via             = ws1 , kw-via , ws1 , name , { ws , "," , ws , name } ;
what            = dq-string ;

action          = kw-set , ws1 , assignment
                | kw-clear , ws1 , name
                | kw-highlight , ws1 , name
                | kw-caption , ws1 , dq-string ;

assignment      = name , ws , "=" , ws , value ;
value           = dq-string | bare-value | expr-value ;
bare-value      = ? one or more characters, none of them whitespace, ";", ",", '"', "{" or "}" ? ;
expr-value      = "{" , { any-char - "}" } , "}" ;          (* reserved: computed values *)

kw-start = ? "start" ? ; kw-via = ? "via" ? ; kw-set = ? "set" ? ;
kw-clear = ? "clear" ? ; kw-highlight = ? "highlight" ? ; kw-caption = ? "caption" ? ;
(* keywords match any letter case *)
```

Notes on reading:

- **Step lines** start at column 1 with a number and a colon, like the brief's draft syntax.
- **Continuation lines** let a long step span several lines. An indented line continues the step above it, and a line ending separates items, just as `;` does:

  ```
  2: MAR -> Main Memory
     "read": CU -> Main Memory
  ```

- **Labels.** `what` (the label a token carries) is always quoted. This keeps `"read": CU -> …` from being confused with a step number such as `2: …`.
- **Comments** start with `#` outside quotes, as in diagrams.

## 2. Meaning

### 2.1 Start state

- **Initial values.** `start:` sets initial values. Elements it does not mention start **empty**.
- **Several start lines** merge, so long lists can span lines.
- **Late start lines.** A `start:` line after a step gives **DL0509** (warning), and is still applied to the start state.
- **No start line.** An animation without `start:` begins with every element empty, and this is valid.
- **Shared diagram.** All animations on one diagram share the diagram but **not** state. Each starts from its own `start:` (FR-61).

### 2.2 Steps and timing

- **Order.** Steps run in the order written. Numbers are expected to be 1, 2, 3 ….
  - A gap gives **DL0505** (warning).
  - A repeated or decreasing number gives **DL0506** (warning).

  Either way, the order of the lines decides.
- **Empty steps.** A step with no items is a pause of one step duration, with **DL0508** (info) (AS-2).
- **Timing (locked, §1 of the brief).**
  - All movements in a step start together.
  - Each token's speed is its route length ÷ the travel time, so every token in the step arrives together.
  - Then the step holds, and the next step starts only after the hold.

  Travel time = `duration` (default 900 ms); hold = `hold` (default 300 ms) (D-027).
- **Reads and writes (simultaneous).** Every item **reads** the state as it was at the **start** of the step, and every change is **written** at the **end** of the travel time. This makes swaps work in one step:

  ```
  1: A -> B; B -> A          # A and B exchange values
  ```

### 2.3 Transfers (`->`)

- **What moves.** `"what": From -> To` moves a token labelled `what`. Without `what`, the token carries From's value at the start of the step.
- **Copy, not move.** On arrival, To holds the value, and From keeps its own (copy semantics, D-023).
- **Empty source.** If From is empty and there is no `what`, **DL0605** (warning) is given. The token is labelled `?`, and To is unchanged.
- **Reversed arrows.** `To <- From` is accepted as `From -> To`, with **DL0504** (warning: write transfers left to right).
- **Routing.** The route is the shortest path through the diagram's wires and bus links that respects their directions. `via X, Y` makes the route pass through X, then Y, in that order. Route length is the drawn path length (AS-4); routes within 8 px of each other count as equally short, so port spacing never decides the way (D-095). A diagram shown as lists, not drawn, counts hops. Routing errors are reported by the link pass:

  | Code | Severity | When |
  |------|----------|------|
  | DL0601 | error | No route from From to To. The item is dropped. |
  | DL0602 | error | Two or more equally short routes and no `via`. The message lists each route and suggests `via`. The first route in declaration order is used, so the animation still plays. |
  | DL0603 | error | A route exists only against a one-way connection (D-025). The item is dropped. |
  | DL0604 | error | A `via` element is not on any route from From to To. The `via` is ignored, and routing falls back to the shortest path. |

- **Same destination (D-024).** If several transfers in one step reach the same element:
  - every token is drawn arriving;
  - the element holds the value of the **first-listed** transfer;
  - **DL0606** (info) is given.

  Signals (`~>`) do not count towards this rule.

**Passing tokens (D-115).** When two tokens of one step travel the same stretch of wire in opposite directions (a swap), each keeps to its right-hand side of its route, half a pill's height off the wire, so neither hides the other. Other tokens travel centred on their wires.

### 2.4 Signals (`~>`)

`"read": CU ~> Main Memory` sends a token along the route exactly like a transfer, and the destination is highlighted on arrival. **No state changes:** the destination keeps its value. A signal from an empty source without a label is shown as `?`, with no DL0605, because it changes nothing (D-094). Signals follow the same routing and timing rules as transfers. Section 4 explains why this exists.

### 2.5 Actions

| Action | Effect | When it applies |
|--------|--------|-----------------|
| `set X = v` | X holds `v` | At the end of travel, with the arrivals. If a `set` and a transfer write the same element in one step, `set` wins, with **DL0607** (info). |
| `clear X` | X becomes empty | At the end of travel. If a `clear` and a transfer target the same element, `clear` wins, with DL0607. Between a `set` and a `clear` of one element in one step, the last listed wins (D-094). |
| `highlight X` | X is highlighted for the whole step | From the start of the step to the end of the hold. |
| `caption "…"` | The step's caption | Shown and announced at the start of the step. Only the first caption in a step is used; more give **DL0507** (warning). |

**Captions.** When a step has no `caption`, one is generated (D-030) from its items in order:

- transfer: `0 moves MAR → Main Memory`;
- signal: `read is signalled CU → Main Memory`;
- `set MAR = 5`: `MAR set to 5`;
- `clear PC`: `PC cleared`;
- `highlight ALU`: `ALU highlighted`.

The parts are joined with `; ` and prefixed with `Step n:`, where `n` is the step's position in the list (as the controls count it), not the number written; the two differ only after DL0505 or DL0506 (A5-03). An empty step reads `Step n: pause`.

**Same page.** An animation and its diagram must be in the same page, or both outside every page: a page can open as a card, which shows a copy of its content. Otherwise the animation gives **DL0513** and is shown as its step list (A5-01).

### 2.6 Values

- **Plain values.** In v1, a value is a **label**: the text of a quoted string, or a bare value such as `0`, `0x1F` or `LOAD`.
- **Computed values (reserved).** `{ PC + 1 }` parses as a computed value but is not evaluated. It gives **DL0510** (info: computed values are not yet supported), and the text inside the braces is shown as the label.

This keeps FR-72 open: later, an `expr` kind can be added to the value union without changing the syntax for labels.

### 2.7 Fence attributes

| Key | Values | Default | Notes |
|-----|--------|---------|-------|
| `for` | A diagram id | **required** | Missing: **DL0501** (error), and the block renders as its source text. Unknown id: **DL0502** (error, with the nearest id as a suggestion), rendered the same way. |
| `name` | Any string | `Animation n` | The control group's label (FR-61). |
| `duration` | `<number>ms` or `<number>s`, from 100 ms to 10 s | `900ms` | Travel time per step. Out of range or malformed: DL0102. |
| `hold` | `<number>ms` or `<number>s`, from 0 to 5 s | `300ms` | Pause after arrival. |

### 2.8 Other diagnostics

| Code | Severity | When |
|------|----------|------|
| DL0503 | error | An item names an element that is not in the diagram (with a suggestion). The item is dropped. Reported by the link pass, which knows the diagram; a `start:` value for an unknown element is dropped the same way. |
| DL0511 | error | A line is neither a step, a continuation, `start:` nor a comment. It is ignored. An **item** that does not follow the grammar (e.g. `PC MAR`, `caption Fetch` without quotes) gives DL0511 too, but only that item is dropped: the other items of the step still play. |
| DL0512 | warning | A continuation line before any step. It is treated as step 1. |
| DL0513 | warning | The animation and its diagram are in different pages (or one is in a page and the other is not). A page can open as a card, which shows a copy of its content, so the two cannot play together; the animation is shown as its step list. |

## 3. Examples

### Valid: the reference sample

```
start: PC = 0
1: PC -> MAR
2: MAR -> Main Memory; "read": CU -> Main Memory
3: "inst": Main Memory -> MDR
4: MDR -> CIR
```

| After step | State | Caption |
|------------|-------|---------|
| start | PC = 0 | |
| 1 | PC = 0, MAR = 0 | Step 1: 0 moves PC → MAR |
| 2 | PC = 0, MAR = 0, Main Memory = 0 (DL0606: `read` also arrives) | Step 2: 0 moves MAR → Main Memory; read moves CU → Main Memory |
| 3 | … MDR = inst | Step 3: inst moves Main Memory → MDR |
| 4 | … CIR = inst | Step 4: inst moves MDR → CIR |

### Valid: the same step written with a signal (recommended)

```
2: MAR -> Main Memory; "read": CU ~> Main Memory
```

No DL0606. Main Memory = 0, and it is highlighted when `read` arrives.

### Valid: bubble sort swap

```
start: A = 7, B = 3
1: caption "7 > 3, so swap"; A -> B; B -> A
```

After step 1, A = 3 and B = 7, because every item reads the state at the start of the step.

### Invalid

| Input | Result |
|-------|--------|
| ` ```animation ` with no `for=` | DL0501. Renders as source. |
| `1: PC -> MRA` | DL0503: unknown element `MRA`; did you mean `MAR`? The item is dropped. |
| `1: Client -> Server` in the network sample | DL0602: two equally short routes (via Router B, via Router C); add `via`. The first is used. |
| `1: Main Memory -> MAR` in the reference sample | DL0603: the address bus is one-way (MAR → Main Memory). Dropped. |
| `1: MAR <- PC` | DL0504 (warning). Treated as `PC -> MAR`. |
| `3: set PC = { PC + 1 }` | DL0510 (info). PC shows `PC + 1`. |
| `1: PC -> MAR`, then `3: MDR -> CIR` | DL0505: step 2 is missing. Runs as two consecutive steps. |
| `5:` | DL0508 (info). A pause. |

## 4. Signal arrow `~>` (OQ-1): recommendation

**Problem.** In the reference sample's step 2, `"read": CU -> Main Memory` is a control signal, not data. Under D-024, Main Memory holds the first-listed value (`0`), which is correct, but every sample shaped like this produces an info diagnostic, and authors cannot say "this is a signal" explicitly.

**Recommendation:**

1. **Adopt `~>`** as a signal arrow: a token that travels and highlights its destination, with no change of state. It reads as "a wavy, softer arrow" in plain text and is not used by any other Dialect syntax.
2. **Leave `demo/fixtures/aqa-7517.md` unchanged.** It is the reference sample and matches the brief word for word. It shows D-024 working (with one info diagnostic).
3. **Use `~>` in demo sample 2** (fetch–decode–execute), and recommend it in the syntax guide for control signals.

Cost: one more arrow in the routing and caption code (about half a day, inside 6.1.1 and 6.1.3). No change to the locked state model, because signals simply do not write state.

This is proposed as D-050, for approval at Gate 3.

## 5. Degradation

Without the library, the block shows as a code block. Its numbered steps read as a plain description of the sequence.
