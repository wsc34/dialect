// ESLint flat config (WBS 2.1.1). Project rules come from CLAUDE.md "Engineering conventions":
//  - the core never imports an adapter (FR-80);
//  - no eval / new Function, and no HTML-string sinks (NFR-06).
// scripts/check-lint-rules.mjs proves each project rule fires.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

/** HTML-string sinks: author content must never reach these (NFR-06). */
const htmlSinks = [
  {
    selector: 'AssignmentExpression[left.property.name=/^(innerHTML|outerHTML)$/]',
    message:
      'Do not assign innerHTML/outerHTML: build DOM nodes, or render escaped HTML at build time (NFR-06).',
  },
  {
    selector: "CallExpression[callee.property.name='insertAdjacentHTML']",
    message: 'Do not use insertAdjacentHTML (NFR-06).',
  },
  {
    selector: "CallExpression[callee.object.name='document'][callee.property.name=/^(write|writeln)$/]",
    message: 'Do not use document.write (NFR-06).',
  },
  {
    selector: "CallExpression[callee.property.name='setAttribute'][arguments.0.value='style']",
    message: 'No inline style attributes: they break the strict CSP (D-041). Use the CSSOM or classes.',
  },
];

/** Anything the core must not depend on (FR-80, ADR 005). */
const adapterImports = {
  patterns: [
    {
      group: ['@dialect-md/*', '!@dialect-md/core'],
      message: 'The core never imports an adapter or the CLI (FR-80).',
    },
    {
      group: [
        '**/markdown-it/**',
        '**/remark/**',
        '**/cli/**',
        '../../markdown-it',
        '../../remark',
        '../../cli',
      ],
      message: 'The core never imports an adapter or the CLI (FR-80).',
    },
    {
      group: ['markdown-it', 'markdown-it/*', 'unified', 'remark-*', 'rehype-*', 'sanitize-html'],
      message: 'The core has no dependencies (ADR 006); hosts provide Markdown services (ADR 005).',
    },
  ],
};

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      'coverage/**',
      'docs/design/mockups/**',
      '**/lint-fixtures/**',
      'e2e/.out/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: {
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-restricted-syntax': ['error', ...htmlSinks],
    },
  },
  {
    files: ['packages/core/**/*.ts'],
    rules: { 'no-restricted-imports': ['error', adapterImports] },
  },
  {
    // Tests may use markdown-it as a CommonMark reference (differential tests); source code may not.
    files: ['packages/core/test/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: adapterImports.patterns.slice(0, 2) }],
    },
  },
);
