/**
 * Dialect AST, link-pass results and timeline types (WBS 1.2.4).
 *
 * Types only: this file must contain no runtime code.
 *
 * Pipeline:
 *   scan + parse  -> DialectDocument (syntax, with source spans)
 *   link          -> LinkResult      (pages <-> nodes, animations -> diagrams)
 *   layout        -> DiagramLayout   (geometry, per diagram)
 *   compile       -> Timeline        (resolved states and token routes, per animation)
 *   render        -> HTML; the browser runtime only ever reads DiagramLayout + Timeline.
 *
 * Value extensibility (FR-72): `Value` is the union of the members of `ValueKinds`.
 * A later release adds a kind (e.g. `expr`) by extending `ValueKinds`. Only the
 * build-time resolver changes: timelines store resolved display text, so the
 * renderer and the runtime player never see `Value` at all.
 */

// ---------------------------------------------------------------------------
// Source positions and diagnostics
// ---------------------------------------------------------------------------

/** 1-based line and column; 0-based UTF-16 offset into the source file. */
export interface SourcePos {
  readonly line: number;
  readonly column: number;
  readonly offset: number;
}

/** A range in the source file, from `start` up to (not including) `end`. */
export interface SourceSpan {
  readonly start: SourcePos;
  readonly end: SourcePos;
}

/**
 * How serious a diagnostic is. `error`: something could not be shown as written; `warning`: shown,
 * but probably not as meant; `info`: worth knowing. Only errors fail a `--strict` build.
 */
export type Severity = 'error' | 'warning' | 'info';

/** Codes are catalogued in docs/spec/diagnostics.md. */
export type DiagnosticCode = `DL${number}`;

/**
 * A problem found in a document: where, how serious, a stable code from the catalogue
 * (`docs/spec/diagnostics.md`), a message and, where one can be found, a suggestion.
 */
export interface Diagnostic {
  readonly code: DiagnosticCode;
  readonly severity: Severity;
  readonly message: string;
  readonly file?: string;
  readonly span: SourceSpan;
  readonly suggestion?: string;
  /** Other places involved, e.g. the first of two duplicate titles. */
  readonly related?: readonly SourceSpan[];
}

// ---------------------------------------------------------------------------
// Shared pieces
// ---------------------------------------------------------------------------

/** Stable id assigned in document order, e.g. "tree0.n3", "page2", "diagram1". */
export type NodeId = string;

/** A title written as inline Markdown (tree nodes, pages). */
export interface Title {
  /** The inline Markdown exactly as written. */
  readonly source: string;
  /** Plain text after stripping inline Markdown (AS-5). */
  readonly text: string;
  /** Matching key: text, NFC, whitespace collapsed, lower-cased (D-012). */
  readonly key: string;
  readonly span: SourceSpan;
}

/** An element or bus name in a diagram or animation. Plain text, not Markdown. */
export interface Name {
  readonly text: string;
  /** NFC, trimmed, whitespace collapsed, lower-cased. */
  readonly key: string;
  /** Reserved: `Main Memory[0]` (D-015). Parsed but ignored in v1 (DL0410). */
  readonly index?: number;
  readonly span: SourceSpan;
}

// ---------------------------------------------------------------------------
// Values (FR-72)
// ---------------------------------------------------------------------------

/** A typed label: the only value kind in v1. */
export interface LabelValue {
  readonly kind: 'label';
  readonly text: string;
  /** True when written as `{ … }`: a reserved computed value shown as text (DL0510). */
  readonly reservedExpression?: boolean;
  readonly span: SourceSpan;
}

/**
 * Registry of value kinds. Extend by declaration merging, e.g.
 *   declare module '@dialect-md/core' { interface ValueKinds { expr: ExprValue } }
 */
export interface ValueKinds {
  label: LabelValue;
}

/**
 * A value an element holds. In v1 always a label (text); the union leaves room for computed values.
 */
export type Value = ValueKinds[keyof ValueKinds];

// ---------------------------------------------------------------------------
// Document and blocks
// ---------------------------------------------------------------------------

/**
 * A parsed document: its front matter, its blocks in source order, and the parser's diagnostics.
 */
export interface DialectDocument {
  readonly file?: string;
  readonly frontMatter: FrontMatter;
  readonly blocks: readonly Block[];
  readonly diagnostics: readonly Diagnostic[];
}

/** The front matter keys Dialect reads. Every other key is ignored. */
export interface FrontMatter {
  /** Only `light` and `dark` are acted on (D-034); other values are reserved (DL0105). */
  readonly theme?: 'light' | 'dark';
  /** How diagrams and tree charts are drawn (D-120); an unknown value gives DL0110. */
  readonly diagramStyle?: DiagramStyle;
}

/** The drawing styles for diagrams and tree charts (D-120). `classic` is the default. */
export type DiagramStyle = 'classic' | 'blueprint';

/** One block of a document, told apart by its `type`. */
export type Block =
  MarkdownBlock | TreeBlock | PageBlock | DiagramBlock | AnimationBlock | SourceFallbackBlock;

/** Ordinary Markdown between Dialect blocks. The host renders it. */
export interface MarkdownBlock {
  readonly type: 'markdown';
  readonly source: string;
  readonly span: SourceSpan;
}

/** A Dialect block that is shown as its source text (e.g. DL0501, DL0901). */
export interface SourceFallbackBlock {
  readonly type: 'source-fallback';
  readonly id: NodeId;
  readonly language: 'tree' | 'diagram' | 'animation' | 'page';
  readonly source: string;
  readonly reason: DiagnosticCode;
  readonly span: SourceSpan;
}

// --- Tree ------------------------------------------------------------------

/** `chart` (default): one focused node with its parent and children (FR-25, D-069); `outline`: the collapsible list (FR-22–FR-24). */
export type TreeLayout = 'chart' | 'outline';

/** A ` ```tree ` block: its root node, and how it is drawn. */
export interface TreeBlock {
  readonly type: 'tree';
  readonly id: NodeId;
  readonly layout: TreeLayout;
  /** Levels expanded by default in the outline (D-014). */
  readonly open: number | 'all';
  readonly root: TreeNode;
  readonly span: SourceSpan;
}

/** A node of a tree: its title, depth (0 for the root) and children. */
export interface TreeNode {
  readonly id: NodeId;
  readonly title: Title;
  /** 0 for the root. */
  readonly depth: number;
  readonly children: readonly TreeNode[];
  readonly span: SourceSpan;
}

// --- Page ------------------------------------------------------------------

/** A `:::page` container: its title and its own blocks, which may include more pages. */
export interface PageBlock {
  readonly type: 'page';
  readonly id: NodeId;
  /** Absent only when DL0301 (no title) was reported. */
  readonly title?: Title;
  /** Number of colons in the opening fence (D-049). */
  readonly fenceLength: number;
  readonly children: readonly Block[];
  readonly span: SourceSpan;
}

// --- Diagram ---------------------------------------------------------------

/** How a diagram is laid out: `bus` (the default) or `flow`. */
export type LayoutName = 'bus' | 'flow';

/** A ` ```diagram ` block: its elements, wires and buses, and its attributes. */
export interface DiagramBlock {
  readonly type: 'diagram';
  readonly id: NodeId;
  /** The author's `id=` attribute, if any (AS-8). */
  readonly diagramId?: string;
  readonly layout: LayoutName;
  /** The author's `title=`, if any; otherwise a name is generated at render time. */
  readonly title?: string;
  /** In declaration order. */
  readonly elements: readonly ElementDecl[];
  readonly wires: readonly Connection[];
  /** In rail order (first appearance of each label). */
  readonly buses: readonly Bus[];
  readonly span: SourceSpan;
}

/** An element, declared by a `box` line or as one of its children, and the box it is inside. */
export interface ElementDecl {
  readonly name: Name;
  /** Name key of the containing box, if any. */
  readonly parent?: string;
}

/** `<-` is normalised to `->` with the endpoints swapped. */
export type Direction = '->' | '<->';

/** A `wire` between two elements, or one link of a bus. */
export interface Connection {
  readonly from: Name;
  readonly to: Name;
  readonly direction: Direction;
  readonly span: SourceSpan;
}

/** A `bus` line: a labelled rail and the connections that drop onto it. */
export interface Bus {
  readonly label: Name;
  readonly links: readonly Connection[];
}

// --- Animation -------------------------------------------------------------

/** An ` ```animation ` block: the diagram it is `for`, its start values and its steps. */
export interface AnimationBlock {
  readonly type: 'animation';
  readonly id: NodeId;
  /** The `for=` attribute. Absent only when DL0501 was reported. */
  readonly target?: string;
  readonly name?: string;
  /** Travel time per step, in ms (D-027). */
  readonly durationMs: number;
  /** Hold after arrival, in ms (D-027). */
  readonly holdMs: number;
  readonly start: readonly Assignment[];
  readonly steps: readonly Step[];
  readonly span: SourceSpan;
}

/** `Name = value`, in a `start:` line or a `set` action. */
export interface Assignment {
  readonly target: Name;
  readonly value: Value;
  readonly span: SourceSpan;
}

/** A numbered step: its items, which all happen together. */
export interface Step {
  /** The number as written; steps run in written order (DL0505, DL0506). */
  readonly number: number;
  readonly items: readonly StepItem[];
  readonly span: SourceSpan;
}

/** Something that happens in a step: a transfer, a signal, or an action. */
export type StepItem = Transfer | Signal | SetAction | ClearAction | HighlightAction | CaptionAction;

interface Movement {
  /** The quoted label; absent means "the source's value at the start of the step". */
  readonly what?: Value;
  readonly from: Name;
  readonly to: Name;
  /** Ordered waypoints. */
  readonly via: readonly Name[];
  readonly span: SourceSpan;
}

/** `->`: copies a value; the destination holds it on arrival (D-023). */
export interface Transfer extends Movement {
  readonly kind: 'transfer';
}

/** `~>`: travels and highlights; no state change (D-050, proposed). */
export interface Signal extends Movement {
  readonly kind: 'signal';
}

/** `set X = v`: X holds `v` at the end of the step. */
export interface SetAction {
  readonly kind: 'set';
  readonly assignment: Assignment;
  readonly span: SourceSpan;
}

/** `clear X`: X is empty at the end of the step. */
export interface ClearAction {
  readonly kind: 'clear';
  readonly target: Name;
  readonly span: SourceSpan;
}

/** `highlight X`: X is highlighted for the whole step. */
export interface HighlightAction {
  readonly kind: 'highlight';
  readonly target: Name;
  readonly span: SourceSpan;
}

/** `caption "…"`: the step's caption, shown and announced as it begins. */
export interface CaptionAction {
  readonly kind: 'caption';
  readonly text: string;
  readonly span: SourceSpan;
}

// ---------------------------------------------------------------------------
// Link pass
// ---------------------------------------------------------------------------

/**
 * What the link pass found: which pages are cards and which nodes open them, which diagram
 * each animation plays on, and each bound animation's precomputed timeline.
 */
export interface LinkResult {
  /** Every titled page, in document order. */
  readonly pages: readonly PageLink[];
  /** Tree node id -> slug of the page it opens. Nodes without a page are absent. */
  readonly nodeTargets: Readonly<Record<NodeId, string>>;
  /** Animation block id -> diagram block id. Unbound animations are absent. */
  readonly animationTargets: Readonly<Record<NodeId, NodeId>>;
  /** Animation block id -> its precomputed timeline (FR-71). Unbound animations are absent. */
  readonly timelines: Readonly<Record<NodeId, Timeline>>;
  readonly diagnostics: readonly Diagnostic[];
}

/** A titled page and how it is shown. */
export interface PageLink {
  readonly pageId: NodeId;
  readonly slug: string;
  /**
   * How the page renders:
   * - card: matched by at least one node, opened as a card;
   * - orphan: no matching node, inline and collapsible (DL0303);
   * - duplicate: a later page with a used title, inline (DL0302).
   */
  readonly presentation: 'card' | 'orphan' | 'duplicate';
}

// ---------------------------------------------------------------------------
// Layout and timeline (build-time output, read by the runtime)
// ---------------------------------------------------------------------------

/** A point in layout units. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Where everything of a diagram is drawn, computed at build time. */
export interface DiagramLayout {
  readonly diagramId: NodeId;
  readonly width: number;
  readonly height: number;
  /** Keyed by element name key. */
  readonly elements: Readonly<Record<string, ElementBox>>;
  /** Drawable segments, referenced by token routes. */
  readonly segments: readonly Segment[];
  /** Bus labels, one per rail, in rail order. */
  readonly labels: readonly BusLabel[];
  /** Where each tap meets its rail (drawn as a dot). */
  readonly junctions: readonly Point[];
}

/** Where a bus's label is drawn. */
export interface BusLabel {
  /** The bus's name key. */
  readonly bus: string;
  /** The text as drawn, fitted to one line (ADR 003). */
  readonly text: string;
  /** The bus's full label, for the accessible name and a tooltip when cut short. */
  readonly label: string;
  readonly truncated?: true;
  /** A two-way bus: a drawn mark follows the text, inside `width` (D-107). */
  readonly twoWay?: true;
  /** The label's box: right-aligned, left of its rail, centred on it. */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Where an element is drawn, and its label as fitted. */
export interface ElementBox {
  /** The full text: the accessible name, and a tooltip when cut short. */
  readonly label: string;
  /** The text as drawn, one entry per line (WBS 5.2.3). */
  readonly lines: readonly string[];
  readonly truncated?: true;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly isContainer: boolean;
  /** Where a value badge is drawn. */
  readonly badge: Point;
}

/** A drawn piece of a diagram, as a polyline: a wire, a bus rail, or a tap onto a rail. */
export interface Segment {
  readonly id: string;
  readonly kind: 'wire' | 'bus-rail' | 'bus-tap';
  /** The wire's link id, or the bus's name key, that this segment draws. */
  readonly link: string;
  /** Polyline in layout units. A wire runs from its `from` end to its `to` end; a tap from its element to its rail. */
  readonly points: readonly Point[];
  readonly length: number;
  /** Arrowheads at the first or last point, pointing out of the line. */
  readonly arrowStart?: boolean;
  readonly arrowEnd?: boolean;
}

/** Resolved display text per element name key. Absent key = empty element. */
export type StateSnapshot = Readonly<Record<string, string>>;

/**
 * An animation worked out in full at build time (ADR 004): its start state and, for each step,
 * the caption, the tokens and their routes, the highlights and the state after it.
 */
export interface Timeline {
  readonly animationId: NodeId;
  readonly diagramId: NodeId;
  readonly name: string;
  readonly durationMs: number;
  readonly holdMs: number;
  readonly start: StateSnapshot;
  readonly steps: readonly TimelineStep[];
  /** False when the animation and its diagram are in different pages (DL0513): list only. */
  readonly playable: boolean;
}

/** One step of a timeline. */
export interface TimelineStep {
  /** Explicit or generated (D-030); also announced in the live region. */
  readonly caption: string;
  /** What happens, with the values that move: the static step list (WBS 6.3.1). */
  readonly summary: string;
  readonly tokens: readonly Token[];
  /** Element keys highlighted for the whole step. */
  readonly highlights: readonly string[];
  /** The state after this step. Step back restores the previous snapshot (D-029). */
  readonly after: StateSnapshot;
}

/**
 * A timeline as the runtime receives it (ADR 004, FR-71): JSON in the `data-timeline` attribute
 * of `<dl-animation>`. Compact, with no ids or names the player does not use. `v` is the format
 * version. Element keys are author text: read them as data (own keys, or a Map), never as
 * object properties.
 */
export interface TimelineData {
  readonly v: 1;
  readonly start: StateSnapshot;
  readonly steps: readonly {
    readonly caption: string;
    readonly highlights: readonly string[];
    readonly after: StateSnapshot;
    readonly tokens: readonly {
      /** `t` transfer, `s` signal. */
      readonly k: 't' | 's';
      readonly label: string;
      readonly from: string;
      readonly to: string;
      /** Corner points as `[x, y]`, in layout units; empty if the token does not travel. */
      readonly points: readonly (readonly [number, number])[];
      readonly offsets: readonly number[];
    }[];
  }[];
}

/** A labelled pill that travels a route in a step. */
export interface Token {
  readonly kind: 'transfer' | 'signal';
  readonly label: string;
  /** Destination element key, highlighted on arrival. */
  readonly to: string;
  /** The source element key. */
  readonly from: string;
  /**
   * The route's corner points in layout units, in travel order (ADR 004). Empty when the
   * diagram is not drawn or the token does not move (source and destination are one element).
   */
  readonly points: readonly Point[];
  /** Per point, the distance so far divided by `length`: the keyframe offsets (ADR 004). */
  readonly offsets: readonly number[];
  /** Total route length; speed = length / durationMs, so every token arrives together. */
  readonly length: number;
}
