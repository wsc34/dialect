/**
 * Front matter (WBS 2.2.6, grammar §2). Only flat `key: value` lines are read, and only the keys
 * Dialect knows. Other keys and YAML structures (e.g. Obsidian tags) are ignored silently.
 */
import type { DiagramStyle, Diagnostic, FrontMatter } from './ast.js';
import { diagnostic } from './diagnostics.js';
import type { FrontMatterNode } from './scan.js';

/** The drawing styles for diagrams and tree charts (D-120), the default first. */
export const DIAGRAM_STYLES: readonly DiagramStyle[] = ['classic', 'blueprint'];

const LINE = /^([A-Za-z][\w-]*)[ \t]*:[ \t]*(.*?)[ \t]*$/s; // `s`: a line may hold U+2028/2029 (8.2.1)

export function readFrontMatter(node: FrontMatterNode | undefined): {
  frontMatter: FrontMatter;
  diagnostics: Diagnostic[];
} {
  const diagnostics: Diagnostic[] = [];
  let theme: 'light' | 'dark' | undefined;
  let diagramStyle: DiagramStyle | undefined;
  for (const line of node?.lines ?? []) {
    const m = LINE.exec(line.text);
    const key = m?.[1];
    if (key !== 'theme' && key !== 'diagram-style') continue;
    const raw = unquote(m?.[2] ?? '');
    const span = {
      start: { line: line.line, column: line.column, offset: line.offset },
      end: {
        line: line.line,
        column: line.column + line.text.length,
        offset: line.offset + line.text.length,
      },
    };
    if (key === 'diagram-style') {
      const known = DIAGRAM_STYLES.find((s) => s === raw.toLowerCase());
      const choices = DIAGRAM_STYLES.map((s) => `\`diagram-style: ${s}\``).join(' or ');
      if (known !== undefined) {
        if (diagramStyle === undefined) diagramStyle = known;
      } else if (raw === '') {
        diagnostics.push(
          diagnostic('DL0104', '`diagram-style` has no value; ignored', span, {
            suggestion: `use ${choices}`,
          }),
        );
      } else {
        diagnostics.push(
          diagnostic('DL0110', `diagram style \`${raw}\` is not known; using \`classic\``, span, {
            suggestion: `use ${choices}`,
          }),
        );
      }
      continue;
    }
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
  return {
    frontMatter: { ...(theme ? { theme } : {}), ...(diagramStyle ? { diagramStyle } : {}) },
    diagnostics,
  };
}

function unquote(value: string): string {
  const m = /^(["'])(.*)\1$/s.exec(value);
  return m ? (m[2] ?? '') : value;
}
