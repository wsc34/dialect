/**
 * @dialect-md/core public entry point.
 * The core never imports an adapter (FR-80); this is enforced by ESLint (eslint.config.js).
 */
export type * from './ast.js';
export { DIAGRAM_STYLES } from './front-matter.js';
export { parse, type ParseOptions } from './parse/document.js';
export { link } from './link.js';
export { countBySeverity, formatDiagnostic, formatDiagnostics, sortDiagnostics } from './format.js';
export { compile, type CompileOptions, type CompileResult, type MarkdownHost } from './compile.js';
