/**
 * Document-level link pass (WBS 2.3.x, grammar-tree-page §4.2–4.3, FR-10 to FR-14).
 *
 * Runs after parsing and before rendering. Links every titled page to every tree node with the
 * same matching key, in any tree and at any depth, including roots (FR-11). Pages share one
 * global namespace (D-010).
 */
import type {
  AnimationBlock,
  Block,
  DiagramBlock,
  Name,
  StepItem,
  DialectDocument,
  Diagnostic,
  NodeId,
  PageBlock,
  PageLink,
  TreeBlock,
  Title,
  TreeNode,
  LinkResult,
  Timeline,
} from './ast.js';
import { diagnostic } from './diagnostics.js';
import { nearest, SuggestionBudget } from './suggest.js';
import { TimelineBuilder } from './animation/timeline.js';

const MAX_SLUG_LENGTH = 64;

/**
 * The link pass (FR-11): matches pages to tree nodes by title, binds animations to diagrams by
 * id, routes and times every animation, and reports what does not match.
 */
export function link(doc: DialectDocument): LinkResult {
  const budget = new SuggestionBudget();
  const diagnostics: Diagnostic[] = [];
  const { pages, trees, diagrams, animations, pageOf } = collect(doc.blocks);

  // Pages, in document order. The first page with a key owns it.
  const slugs = new Slugger();
  const owner = new Map<string, { page: PageBlock; slug: string }>();
  const links: { pageId: NodeId; slug: string; key: string }[] = [];
  for (const page of pages) {
    if (!page.title) continue; // DL0301: rendered inline as "Untitled page"
    const slug = slugs.next(page.title.key);
    links.push({ pageId: page.id, slug, key: page.title.key });
    const first = owner.get(page.title.key);
    if (!first) {
      owner.set(page.title.key, { page, slug });
      continue;
    }
    // DL0302 (D-010): the first page wins; this one renders inline, so no content is lost.
    const firstTitle = first.page.title as Title;
    diagnostics.push(
      diagnostic(
        'DL0302',
        `duplicate page title \`${page.title.text}\` (first defined at line ${firstTitle.span.start.line})`,
        page.title.span,
        { related: [firstTitle.span], suggestion: 'rename one of the pages; this one is shown inline' },
      ),
    );
  }

  // Tree nodes → pages.
  const nodeTargets: Record<NodeId, string> = {};
  const matchedKeys = new Set<string>();
  for (const tree of trees) {
    const seen = new Map<string, TreeNode[]>();
    for (const node of walk(tree.root)) {
      const target = owner.get(node.title.key);
      if (!target) continue;
      nodeTargets[node.id] = target.slug;
      matchedKeys.add(node.title.key);
      const list = seen.get(node.title.key) ?? [];
      list.push(node);
      seen.set(node.title.key, list);
    }
    for (const nodes of seen.values()) {
      if (nodes.length < 2) continue;
      const [first, ...rest] = nodes as [TreeNode, ...TreeNode[]];
      diagnostics.push(
        diagnostic(
          'DL0304',
          `\`${first.title.text}\` appears ${nodes.length} times in this tree; all open the same page`,
          (rest[0] as TreeNode).title.span,
          { related: nodes.map((n) => n.title.span) },
        ),
      );
    }
  }

  // DL0303: pages that no node opens render inline, collapsible (D-013).
  const nodeTitles = [...new Set(trees.flatMap((t) => walk(t.root).map((n) => n.title.text)))];
  for (const [key, { page }] of owner) {
    if (matchedKeys.has(key)) continue;
    const title = page.title as Title;
    const guess = nearest(title.text, nodeTitles, undefined, budget);
    diagnostics.push(
      diagnostic('DL0303', `no tree node titled \`${title.text}\``, title.span, {
        suggestion: guess
          ? `did you mean \`${guess}\`?`
          : 'add a tree node with the same title to open it as a card; until then it is shown inline',
      }),
    );
  }

  const result: PageLink[] = links.map((l) => ({
    pageId: l.pageId,
    slug: l.slug,
    presentation:
      owner.get(l.key)?.page.id !== l.pageId ? 'duplicate' : matchedKeys.has(l.key) ? 'card' : 'orphan',
  }));

  const bound = bindAnimations(diagrams, animations, pageOf, diagnostics, budget);
  return {
    pages: result,
    nodeTargets,
    animationTargets: bound.targets,
    timelines: bound.timelines,
    diagnostics,
  };
}

/**
 * Binds each animation to its diagram by `for=` (FR-14), anywhere in the document, and checks
 * the element names the animation uses (FR-51). Unbound animations are absent from the result
 * and render as source (DL0502). Items naming unknown elements are reported here (DL0503); the
 * timeline compiler skips them without reporting again.
 */
function bindAnimations(
  diagrams: readonly DiagramBlock[],
  animations: readonly AnimationBlock[],
  pageOf: ReadonlyMap<NodeId, NodeId | undefined>,
  diagnostics: Diagnostic[],
  budget: SuggestionBudget,
): { targets: Record<NodeId, NodeId>; timelines: Record<NodeId, Timeline> } {
  const byId = new Map<string, DiagramBlock>();
  for (const d of diagrams) {
    if (d.diagramId === undefined) continue;
    const first = byId.get(d.diagramId);
    if (first) {
      diagnostics.push(
        diagnostic(
          'DL0412',
          `duplicate diagram id \`${d.diagramId}\` (first at line ${first.span.start.line})`,
          d.span,
          {
            related: [first.span],
            suggestion: 'give each diagram its own id; animations attach to the first',
          },
        ),
      );
    } else {
      byId.set(d.diagramId, d);
    }
  }

  const targets: Record<NodeId, NodeId> = {};
  const timelines: Record<NodeId, Timeline> = {};
  const builder = new TimelineBuilder();
  for (const [index, animation] of animations.entries()) {
    if (animation.target === undefined) continue; // DL0501, already a source fallback
    const diagram = byId.get(animation.target);
    if (!diagram) {
      const guess = nearest(animation.target, byId.keys(), undefined, budget);
      diagnostics.push(
        diagnostic('DL0502', `no diagram with id \`${animation.target}\``, animation.span, {
          suggestion: guess
            ? `did you mean \`${guess}\`?`
            : byId.size === 0
              ? 'give the diagram an id, e.g. ```diagram id=cpu'
              : `diagram ids in this document: ${[...byId.keys()].map((k) => `\`${k}\``).join(', ')}`,
        }),
      );
      continue;
    }
    targets[animation.id] = diagram.id;
    const known = new Set(diagram.elements.map((e) => e.name.key));
    const names = diagram.elements.map((e) => e.name.text);
    const check = (name: Name): void => {
      if (known.has(name.key)) return;
      const guess = nearest(name.text, names, undefined, budget);
      diagnostics.push(
        diagnostic('DL0503', `unknown element \`${name.text}\``, name.span, {
          suggestion: guess ? `did you mean \`${guess}\`?` : `it is not in diagram \`${animation.target}\``,
        }),
      );
    };
    for (const a of animation.start) check(a.target);
    for (const step of animation.steps) for (const item of step.items) itemNames(item).forEach(check);
    // Routes and state (WBS 6.1.1–6.1.3): the timeline, with its diagnostics.
    const built = builder.build(animation, diagram, animation.name ?? `Animation ${index + 1}`);
    // A page can open as a card, which holds a copy of its content: an animation and its diagram
    // on either side of a page's edge cannot play together (A5-01). The step list stays.
    const together = pageOf.get(animation.id) === pageOf.get(diagram.id);
    if (!together) {
      diagnostics.push(
        diagnostic(
          'DL0513',
          `animation and diagram \`${animation.target}\` are not in the same page; it is shown as a step list`,
          animation.span,
          { related: [diagram.span], suggestion: 'put the animation in the same page as its diagram' },
        ),
      );
    }
    timelines[animation.id] = { ...built.timeline, playable: together };
    diagnostics.push(...built.diagnostics);
  }
  return { targets, timelines };
}

/** Element names an animation item refers to. */
function itemNames(item: StepItem): Name[] {
  switch (item.kind) {
    case 'transfer':
    case 'signal':
      return [item.from, item.to, ...item.via];
    case 'set':
      return [item.assignment.target];
    case 'clear':
    case 'highlight':
      return [item.target];
    case 'caption':
      return [];
  }
}

/** Every page and tree in document order, including those nested in pages. */
function collect(blocks: readonly Block[]): {
  pages: PageBlock[];
  trees: TreeBlock[];
  diagrams: DiagramBlock[];
  animations: AnimationBlock[];
  /** The innermost page holding each diagram and animation; absent outside every page. */
  pageOf: Map<NodeId, NodeId | undefined>;
} {
  const pages: PageBlock[] = [];
  const trees: TreeBlock[] = [];
  const diagrams: DiagramBlock[] = [];
  const animations: AnimationBlock[] = [];
  const pageOf = new Map<NodeId, NodeId | undefined>();
  const visit = (list: readonly Block[], page: NodeId | undefined): void => {
    for (const block of list) {
      if (block.type === 'diagram' || block.type === 'animation') pageOf.set(block.id, page);
      if (block.type === 'page') {
        pages.push(block);
        visit(block.children, block.id);
      } else if (block.type === 'tree') {
        trees.push(block);
      } else if (block.type === 'diagram') {
        diagrams.push(block);
      } else if (block.type === 'animation') {
        animations.push(block);
      }
    }
  };
  visit(blocks, undefined);
  return { pages, trees, diagrams, animations, pageOf };
}

/** Tree nodes in document order (iterative, so deep trees cannot overflow the stack). */
export function walk(root: TreeNode): TreeNode[] {
  const out: TreeNode[] = [];
  const stack: TreeNode[] = [root];
  while (stack.length > 0) {
    const node = stack.pop() as TreeNode;
    out.push(node);
    for (let k = node.children.length - 1; k >= 0; k--) stack.push(node.children[k] as TreeNode);
  }
  return out;
}

/** Slugs from matching keys (grammar §4.3), unique in document order. */
class Slugger {
  private readonly used = new Set<string>();

  next(key: string): string {
    const base = slugify(key);
    let slug = base;
    for (let n = 2; this.used.has(slug); n++) slug = `${base}-${n}`;
    this.used.add(slug);
    return slug;
  }
}

export function slugify(key: string): string {
  const slug = key
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/, '');
  return slug === '' ? 'page' : slug;
}
