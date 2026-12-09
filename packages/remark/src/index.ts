/**
 * @dialect-md/remark (WBS 7.1.2, FR-82, ADR 005): Dialect with unified/remark as the Markdown
 * host.
 *
 *     import { dialect } from '@dialect-md/remark';
 *     const { html, diagnostics } = dialect(source, { remarkPlugins: [remarkMath] });
 *
 * As with markdown-it, the core finds the Dialect blocks and asks the host to render the prose,
 * once for the whole document (ADR 005). The host is a unified processor this package builds:
 * remark-parse, remark-gfm, the author's remark plugins, remark-rehype, the author's rehype
 * plugins, a URL filter, rehype-stringify. Building it here keeps the host's safety contract
 * (ADR 005 amendment, A1-15) by construction:
 *
 * - raw HTML is dropped unless `allowDangerousHtml` is set (the author's opt-in, D-016);
 * - the URL filter runs after every author plugin and removes `javascript:`, `vbscript:`,
 *   `file:` and non-image `data:` URLs from every element, as markdown-it's `validateLink` does.
 *   remark itself does not filter URLs.
 */
import { compile, type CompileOptions, type CompileResult, type MarkdownHost } from '@dialect-md/core';
import rehypeStringify from 'rehype-stringify';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified, type PluggableList } from 'unified';

/** Options for `dialect`: those of `compile`, and the remark and rehype plugins for the prose. */
export interface DialectRemarkOptions extends CompileOptions {
  /** remark plugins for the prose, run after remark-gfm. */
  readonly remarkPlugins?: PluggableList;
  /** rehype plugins for the prose, run before the URL filter and rehype-stringify. */
  readonly rehypePlugins?: PluggableList;
  /** Keep raw HTML in the prose (D-016). Off by default: raw HTML is dropped. */
  readonly allowDangerousHtml?: boolean;
}

/** Compiles a Dialect document with remark rendering its prose. */
export function dialect(source: string, options: DialectRemarkOptions = {}): CompileResult {
  return compile(source, remarkHost(options), options); // compile reads only its own options
}

/** The Markdown host on its own, for callers that use the core directly. */
export function remarkHost(
  options: Pick<DialectRemarkOptions, 'remarkPlugins' | 'rehypePlugins' | 'allowDangerousHtml'> = {},
): MarkdownHost {
  const dangerous = options.allowDangerousHtml === true;
  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(options.remarkPlugins ?? [])
    .use(remarkRehype, { allowDangerousHtml: dangerous })
    .use(options.rehypePlugins ?? [])
    .use(safeUrls)
    .use(rehypeStringify, { allowDangerousHtml: dangerous })
    .freeze();
  return { renderBlocks: (markdown) => String(processor.processSync(markdown)) };
}

/**
 * Properties that hold a URL (hast property names): those remark makes, and those an author's
 * rehype plugin could add (A6-09).
 */
const URL_PROPERTIES = [
  'href',
  'src',
  'cite',
  'action',
  'formAction',
  'poster',
  'srcSet',
  'xLinkHref',
  'data',
  'ping',
  'background',
  'longDesc',
  'codeBase',
  'manifest',
  'profile',
  'itemId',
];

/** Properties dropped whatever they hold: a whole document, scripts included (A6-09). */
const DROPPED_PROPERTIES = ['srcDoc'];

/** As markdown-it's `validateLink` (A1-15). */
const BAD_PROTOCOL = /^(?:vbscript|javascript|file|data):/;
const GOOD_DATA = /^data:image\/(?:gif|png|jpeg|webp);/;

/** Whether a URL is safe to keep, after removing what browsers ignore in a scheme. */
export function safeUrl(url: string): boolean {
  // Browsers drop ASCII whitespace and control characters inside a scheme, and ignore case.
  // eslint-disable-next-line no-control-regex
  const plain = url.replace(/[\u0000- \u007f-\u009f]/g, '').toLowerCase();
  return !BAD_PROTOCOL.test(plain) || GOOD_DATA.test(plain);
}

interface HastNode {
  type: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

/** A rehype plugin: removes unsafe URLs from every element, after every other plugin. */
function safeUrls() {
  return (tree: HastNode): void => {
    const stack: HastNode[] = [tree];
    while (stack.length > 0) {
      const node = stack.pop() as HastNode;
      if (node.type === 'element' && node.properties) {
        for (const name of URL_PROPERTIES) {
          const value = node.properties[name];
          const urls = Array.isArray(value) ? value.map(String) : value === undefined ? [] : [String(value)];
          if (urls.some((u) => !safeUrl(u))) Reflect.deleteProperty(node.properties, name);
        }
        for (const name of DROPPED_PROPERTIES) Reflect.deleteProperty(node.properties, name);
      }
      if (node.children) stack.push(...node.children);
    }
  };
}
