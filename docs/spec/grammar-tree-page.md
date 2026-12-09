# Grammar: fence attributes, front matter, `tree` and `:::page`

Status: **draft for Gate 3** (WBS 1.2.1). Covers FR-02, FR-03, FR-05, FR-10, FR-20.

## Notation

The grammar uses ISO-style EBNF:

- `=` defines a rule and `;` ends it;
- `|` means "or", `[ … ]` means optional, and `{ … }` means zero or more repetitions;
- `"x"` is a literal, and `? … ?` is a description in words.

The grammars are **line-based**. Each rule applies to one line after the line ending has been removed, unless the rule says otherwise. Diagnostic codes (`DLnnnn`) are listed in `docs/spec/diagnostics.md` (WBS 1.2.4).

Shared terminals:

```ebnf
ws          = { " " | "\t" } ;
ws1         = ( " " | "\t" ) , ws ;
eol         = ? end of line ? ;
any-char    = ? any Unicode character except a line ending ? ;
text        = any-char , { any-char } ;
digit       = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" ;
integer     = digit , { digit } ;
dq-string   = '"' , { dq-char } , '"' ;
dq-char     = ? any character except '"', "\" and a line ending ? | "\" , ( '"' | "\" ) ;
```

## 1. Fence attributes

Every Dialect fence names its language first. Attributes follow on the same line.

````ebnf
dialect-fence-open = fence-marker , language , { ws1 , attribute } , ws , eol ;
fence-marker       = "```" , { "`" } | "~~~" , { "~" } ;      (* as in CommonMark *)
language           = "tree" | "diagram" | "animation" ;
attribute          = attr-key , "=" , attr-value ;
attr-key           = lower , { lower | digit | "-" } ;
lower              = ? "a" to "z" ? ;
attr-value         = bare-value | dq-string ;
bare-value         = ? one or more characters, none of them whitespace or '"' ? ;
````

Rules:

- **Known keys by language.** Any other key gives **DL0101** (warning), and the attribute is ignored.

  | Language | Keys |
  |----------|------|
  | `tree` | `layout`, `open` |
  | `diagram` | `id`, `layout`, `title` |
  | `animation` | `for`, `name`, `duration`, `hold` |

- **Invalid values.** A value that does not match its key's rule (e.g. `open=lots`) gives **DL0102** (warning). The default is used instead.
- **Repeated keys.** If a key appears more than once, the first one wins and **DL0103** (warning) is given.
- **Case.** Keys are case-sensitive. Language names match case-insensitively, as in CommonMark info strings.
- **Degradation.** GitHub and Obsidian use only the first word of the info string, so a Dialect fence shows as a plain code block containing the readable source.

Valid:

````markdown
```tree open=all
```diagram id=cpu layout=bus title="Von Neumann CPU"
```animation for=cpu name="Fetch" duration=1.5s
````

Invalid:

| Input | Result |
|-------|--------|
| ` ```tree open=lots ` | DL0102: `open` must be `all` or a whole number ≥ 1; the default (2) is used |
| ` ```diagram id=cpu colour=red ` | DL0101: unknown attribute `colour` for `diagram`; ignored |
| ` ```animation for=cpu for=gpu ` | DL0103: `for` is given twice; the first (`cpu`) is used |

## 2. Front matter

```ebnf
front-matter = "---" , eol , { fm-line } , "---" , eol ;   (* only at line 1 of the file *)
fm-line      = fm-key , ws , ":" , ws , fm-value , eol | ws , eol | "#" , text , eol ;
fm-key       = ? a letter, then letters, digits, "_" or "-" ? ;
fm-value     = dq-string | ? the rest of the line, trimmed ? ;
```

Rules:

- Only flat `key: value` scalars are read. Front matter is YAML, so other tools (such as Obsidian tags) can keep their own keys. Dialect **ignores keys it does not know, with no diagnostic**.
- Dialect reads two keys. `theme: light` or `theme: dark` forces the colour scheme (FR-05); any other theme value gives **DL0105** (info: theme presets are reserved) and is ignored. `diagram-style: classic` or `diagram-style: blueprint` chooses how diagrams and tree charts are drawn (FR-94, D-120), in any letter case, and wins over the CLI's `--diagram-style`; any other value gives **DL0110** (info) and the classic style. For either key, an empty value gives **DL0104**, and the first valid line wins.
- If a line Dialect needs to read is malformed, **DL0104** (warning) is given and the front matter is ignored. It is never rendered as content.
- If the front matter is **never closed**, the opening `---` is not front matter at all: the document is treated as ordinary Markdown, with **DL0104** (warning). Otherwise one missing line would hide the whole document.

## 3. Tree

A ` ```tree ` fence holds one tree.

```ebnf
tree-block   = { blank-line } , root-line , { blank-line | item-line | stray-line } ;
blank-line   = ws , eol ;
root-line    = ws , title , eol ;                        (* the first non-blank line *)
item-line    = indent , marker , ws1 , title , eol ;
stray-line   = ws , title , eol ;                        (* a non-blank line with no marker: see DL0203 *)
indent       = ws ;
marker       = "-" | "*" | "+" ;
title        = ? inline Markdown, at least one non-space character ? ;
```

### 3.1 Structure

- **Root.** The first non-blank line is the root. If it starts with a list marker, the marker is removed and **DL0202** (warning: "the first line is the root; its list marker was ignored") is given.
- **Indent width.** Indentation is measured in columns, with tabs expanding to the next multiple of 4, as in CommonMark.
- **Depth.** Each item's depth comes from an indent stack:
  - an item indented more than the previous item is its **child**;
  - an item with the same indent is a **sibling**;
  - an item with less indent closes levels until an open level with the same indent is found.
- **Inconsistent indent.** If no open level has the same indent (e.g. 0, 4, then 2), the item becomes a child of the nearest open item with less indent, and **DL0204** (warning: inconsistent indentation) is given. This matches how CommonMark reads a 2-space indent under `- `.
- **Children of the root.** Items with the smallest indent in the block are children of the root.
- **Stray lines.** A non-blank line with no marker becomes a sibling of the previous item, so no content is lost, and **DL0203** (warning: "not a list item") is given. A stray line directly after the root becomes a child of the root.
- **Below every level.** An item indented less than every open item is a child of the root, with no diagnostic (this is the "children of the root" rule).
- **Empty items.** An item whose title is empty after trimming is dropped, with **DL0205** (warning).
- **Empty trees.** A tree with no root gives **DL0201** (warning) and renders nothing.
- **Mixed markers.** Mixed markers (`-`, `*`, `+`) are allowed, with no diagnostic.

### 3.2 Titles

- **Rendering.** Titles are inline Markdown. Emphasis, strong, strikethrough and code spans render normally. Links, images and raw HTML render as their plain text (link text, image alt, escaped HTML), so a clickable node never contains another interactive element. A dropped link gives **DL0305** (info).
- **Matching key.** The **matching key** of a title is its plain text (AS-5), with these steps applied in order:
  1. Strip inline Markdown, keeping text content: the text of code spans, emphasis and links, and the alt text of images.
  2. Unicode NFC.
  3. Trim, and collapse every run of whitespace to one space.
  4. Lower-case with the locale-independent Unicode default mapping (`String.prototype.toLowerCase`).

Numbering is part of the title: `4.7 Foo` and `Foo` do not match (D-012).

**Following the host.** Step 1 follows markdown-it, the reference host (ADR 005), and is checked against it on generated titles. Where markdown-it and the CommonMark reference implementation differ (for example, a link inside an image inside a link), the key matches what the reader sees rendered. Brackets nested more than 32 deep are plain text, so hostile input cannot exhaust the stack.

**Reference-style links** (`[text][ref]`) in a title are only recognised once the document's link definitions are known. Until WBS 2.5.1 (risk R-18), the parser keeps them as literal text in the key.

### 3.3 Fence attributes `layout` and `open`

`layout` takes `chart` (the default) or `outline` (D-069, D-092). A chart shows one focused node with its parent above and its children below, and a breadcrumb trail; an outline is the collapsible list. Any other value gives **DL0102** and the chart is used.

`open` takes `all` or an integer n ≥ 1 (the number of levels shown expanded in an outline; a chart ignores it). The default is `open=2` (D-014). Without JS, and in print, every tree is the fully expanded list (FR-92, FR-93).

### 3.4 Examples

Valid, including the reference sample shape:

````markdown
```tree
AQA 7517
- 4.1 Fundamentals of programming
- 4.7 Fundamentals of computer organisation and architecture
  - 4.7.1 Internal hardware components
    - Processor
      * Registers
        + Program counter
```
````

Result: a root and 6 nodes, 6 levels deep. `+ Program counter` is at depth 5 (the root is depth 0).

| Input | Result |
|-------|--------|
| A first line of `- AQA 7517` | DL0202. The root is `AQA 7517`. |
| Items indented 0, 4, then 2 spaces | DL0204. The 2-space item becomes a child of the 0-indent item, so it is a sibling of the 4-space item. |
| A line `See also` with no marker | DL0203. Becomes a sibling of the previous item. |
| A line `- ` | DL0205. Dropped. |
| A fence with only blank lines | DL0201. Renders nothing. |
| `- [4.2 Data](https://example.com)` | DL0305. Renders as the text "4.2 Data". Matching key `4.2 data`. |

## 4. `:::page` container

```ebnf
page-open    = colons , ws , "page" , ws1 , page-title , ws , eol ;
page-close   = colons , ws , eol ;
colons       = ":::" , { ":" } ;
page-title   = text ;                       (* inline Markdown, as for tree titles *)
```

### 4.1 Structure

- **Body.** A page holds ordinary Markdown, including other Dialect blocks and nested pages.
- **Code blocks.** Lines inside fenced or indented code blocks are never directives.
  - **Code fences win.** Inside any fenced code block, whatever its language, a `:::` line is code, even inside a page. This matches CommonMark and how GitHub shows the file.
  - **Unclosed code fences.** A code fence that is never closed runs to the end of the document, so it may swallow a page's closer. It gives **DL0109** (warning) at the fence, which explains the DL0106 that follows.
  - **Indentation.** A fence or directive line may be indented by at most 3 spaces. A line indented 4 or more columns (a tab counts as 4) is never Dialect syntax.
  - **Fence content.** Fence content loses up to the opening fence's indentation, counted in columns as CommonMark does. A partly consumed tab leaves its remaining columns as spaces.
- **Where blocks can go.** Dialect blocks are found at the top level of the document and inside pages. Lists and blockquotes are not containers for them:
  - A fence inside a blockquote (`> ```tree`) is left to the host as Markdown.
  - A fence indented 2–3 spaces under a list item is treated as a top-level block, although CommonMark would place it inside the item.

  The syntax guide says: put Dialect blocks at the top level or inside a page.
- **Matching closers (stack-based).** The scanner keeps a stack of open containers. A `page-close` line closes the innermost open container that has **the same number of colons**.
- **Nesting.** Make the **outer** fence longer, as `remark-directive` and `markdown-it-container` expect:

  ```markdown
  ::::page 4.7 Computer organisation
  Outer text.

  :::page 4.7.1 Internal hardware components
  Inner text.
  :::

  ::::
  ```

  Dialect's own scanner also accepts the reverse (a longer inner fence), because closers match by exact length. The docs recommend the outer-longer form only, so the syntax still works in other directive-aware tools. This refines the wording of D-008 (see D-049).
- **Closer mismatch.** A closer whose length matches no open container closes the innermost container that is **shorter** than it, with **DL0108** (warning: closing fence length does not match). If there is no such container, the line is a stray closer: **DL0107** (warning), and it renders as text.
- **Unclosed page.** A page with no closer runs to the end of its enclosing container (or of the document). It gives **DL0106** (error: unclosed `:::page`), and its content still renders.
- **Missing title.** `:::page` with no title gives **DL0301** (error). The block renders inline as a plain section headed "Untitled page".
- **Other directives.** Other container names (e.g. `:::note`) are **not Dialect's**: the scanner leaves them untouched for the host or other plugins.

### 4.2 Linking (link pass, FR-10 to FR-13)

- **Matching.** A page matches every tree node, in any tree and at any depth, whose matching key equals the page title's matching key (section 3.2).
- **Duplicate titles.** Pages share one global namespace, whatever their nesting. A duplicate page key gives **DL0302** (error, naming both lines). The first page in document order wins, and later ones render inline as plain sections.
- **Orphan pages.** A page that no node matches gives **DL0303** (warning) with the nearest title as a suggestion. The nearest title is the smallest Levenshtein distance over the matching keys, offered only if the distance is ≤ 40 % of the key's length. The page renders inline as a collapsible section.
- **Repeated node titles.** Two nodes with the same key **in the same tree** give **DL0304** (info). Both open the page. The info is only given when a page has that title: repeated headings that open nothing (e.g. "Introduction" under several topics) are harmless.

### 4.3 Slugs (FR-32)

A page's slug is built from its matching key:

1. NFKD, then remove combining marks.
2. Replace every run of characters other than `a–z` and `0–9` with `-`.
3. Trim `-` from both ends and cut to 64 characters.

An empty result becomes `page`. Repeated slugs get `-2`, `-3` … in document order, skipping any suffix another page already uses as its natural slug. Untitled pages (DL0301) get no slug. Example: `4.7 Fundamentals of computer organisation and architecture` → `4-7-fundamentals-of-computer-organisation-and-architecture`.

### 4.4 Degradation

Without the library, `:::page 4.7 …` and `:::` show as plain paragraphs around the page content. The title is still visible next to the content, so the file reads as a labelled section on GitHub and in Obsidian.
