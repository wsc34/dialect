/**
 * @dialect-md/markdown-it (WBS 7.1.1, FR-81, ADR 005): Dialect as a markdown-it plugin.
 *
 *     import MarkdownIt from 'markdown-it';
 *     import dialect from '@dialect-md/markdown-it';
 *     const md = new MarkdownIt().use(dialect);
 *     const html = md.render(source);
 *
 * The plugin works at the `render` level (ADR 005): `md.render` hands the whole document to the
 * core, which finds the Dialect blocks itself and asks this same `md` (with every other plugin and
 * option the author set) to render the prose, once for the whole document. The plugin adds no
 * parsing rules, so `md.parse` and `md.renderInline` are unchanged and there is nothing for the
 * two to disagree on (R-10).
 *
 * Host contract (ADR 005, A1-15): the prose is the host's. markdown-it escapes raw HTML unless
 * `html: true` is set (the author's opt-in, D-016), and its `validateLink` refuses `javascript:`,
 * `vbscript:`, `file:` and non-image `data:` URLs. The plugin refuses to start if `validateLink`
 * accepts a `javascript:` URL, so a permissive replacement cannot let one into a page.
 */
import { compile, type CompileOptions, type CompileResult, type Diagnostic } from '@dialect-md/core';
import type MarkdownItClass from 'markdown-it';

/** A markdown-it instance. */
type MarkdownIt = InstanceType<typeof MarkdownItClass>;

/** Options for the plugin: those of `compile`, and a diagnostics callback. */
export interface DialectOptions extends CompileOptions {
  /** Called after each render with its diagnostics, for example to print them. */
  readonly onDiagnostics?: (diagnostics: readonly Diagnostic[], result: CompileResult) => void;
}

/** What a render leaves in its `env` object, when one is passed to `md.render(src, env)`. */
export interface DialectEnv {
  [key: string | symbol]: unknown;
  dialect?: {
    readonly diagnostics: readonly Diagnostic[];
    /** True when the prose had to be rendered chunk by chunk (ADR 005 amendment). */
    readonly proseFallback: boolean;
  };
}

const APPLIED = Symbol.for('@dialect-md/markdown-it');

/** Spellings a safe `validateLink` refuses (ADR 005; A6-08: not only the lowercase one). */
const UNSAFE_LINKS = [
  'javascript:alert(1)',
  'JAVASCRIPT:alert(1)',
  'JavaScript:alert(1)',
  'vbscript:msgbox(1)',
  'data:text/html,<script>alert(1)</script>',
];

/**
 * The markdown-it plugin: `md.use(dialect, options)`. After it, `md.render` compiles Dialect
 * blocks and renders the prose with this same `md`, so its options and plugins apply. Throws if
 * `md.validateLink` accepts `javascript:` URLs.
 */
export default function dialect(md: MarkdownIt, options: DialectOptions = {}): void {
  const host = md as MarkdownIt & { [APPLIED]?: true };
  if (host[APPLIED]) return; // `use` twice: one wrapper is enough
  if (UNSAFE_LINKS.some((url) => md.validateLink(url))) {
    throw new TypeError(
      '@dialect-md/markdown-it: md.validateLink accepts javascript: URLs; Dialect needs one that refuses them (ADR 005)',
    );
  }
  host[APPLIED] = true;
  const { onDiagnostics, ...compileOptions } = options;
  const render = md.render.bind(md); // the host's own renderer, with the author's plugins
  md.render = (src: string, env?: DialectEnv): string => {
    // One env for the whole document, so reference links and footnotes reach across blocks.
    const shared: DialectEnv = env ?? {};
    const result = compile(src, { renderBlocks: (markdown) => render(markdown, shared) }, compileOptions);
    shared.dialect = {
      diagnostics: result.diagnostics,
      proseFallback: result.proseFallback,
    };
    onDiagnostics?.(result.diagnostics, result);
    return result.html;
  };
}
