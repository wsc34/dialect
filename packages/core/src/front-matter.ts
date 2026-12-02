/**
 * Front matter (WBS 2.2.6, grammar §2). Only flat `key: value` lines are read, and only the keys
 * Dialect knows. Other keys and YAML structures (e.g. Obsidian tags) are ignored silently.
 */
import type { Diagnostic, FrontMatter } from './ast.js';
import { diagnostic } from './diagnostics.js';
import type { FrontMatterNode } from './scan.js';

const LINE = /^([A-Za-z][\w-]*)[ \t]*:[ \t]*(.*?)[ \t]*$/;

export function readFrontMatter(node: FrontMatterNode | undefined): {
  frontMatter: FrontMatter;
  diagnostics: Diagnostic[];
} {
  const diagnostics: Diagnostic[] = [];
  let theme: 'light' | 'dark' | undefined;
  for (const line of node?.lines ?? []) {
    const m = LINE.exec(line.text);
    if (!m || m[1] !== 'theme') continue;
    const raw = unquote(m[2] ?? '');
    const span = {
      start: { line: line.line, column: line.column, offset: line.offset },
      end: {
        line: line.line,
        column: line.column + line.text.length,
        offset: line.offset + line.text.length,
      },
    };
    if (raw === 'light' || raw === 'dark') {
      if (theme === undefined) theme = raw;
    } else if (raw === '') {
      diagnostics.push(
        diagnostic('DL0104', '`theme` has no value; ignored', span, {
          suggestion: 'use `theme: light` or `theme: dark`',
        }),
      );
    } else {
      diagnostics.push(
        diagnostic('DL0105', `theme \`${raw}\` is reserved for future presets; ignored`, span, {
          suggestion: 'use `theme: light` or `theme: dark`',
        }),
      );
    }
  }
  return { frontMatter: theme ? { theme } : {}, diagnostics };
}

function unquote(value: string): string {
  const m = /^(["'])(.*)\1$/.exec(value);
  return m ? (m[2] ?? '') : value;
}
