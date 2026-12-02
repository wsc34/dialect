import type { SourceSpan } from '../../src/ast.js';
import type { ScanNode, ScanResult } from '../../src/scan.js';

export const text = (source: string, span: SourceSpan): string =>
  source.slice(span.start.offset, span.end.offset);

/** Concatenates the scan tree back into source text: must equal the input exactly. */
export function reconstruct(source: string, result: ScanResult): string {
  const nodes = (list: readonly ScanNode[]): string => list.map((n) => text(source, n.span)).join('');
  return (result.frontMatter ? text(source, result.frontMatter.span) : '') + nodes(result.children);
}

/** Checks every page's children tile the page body exactly, between its open and close lines. */
export function pagesTile(source: string, list: readonly ScanNode[]): boolean {
  return list.every((n) => {
    if (n.kind !== 'page') return true;
    const inner = n.children.map((c) => text(source, c.span)).join('');
    const whole = text(source, n.span);
    const open = text(source, n.openSpan);
    return whole.startsWith(open + inner) && pagesTile(source, n.children);
  });
}

/** Compact outline of a scan tree for readable assertions. */
export function outline(result: ScanResult): string[] {
  const out: string[] = [];
  const walk = (list: readonly ScanNode[], depth: number): void => {
    for (const n of list) {
      const pad = '  '.repeat(depth);
      const lines = `${n.span.start.line}-${n.span.end.line - (n.span.end.column === 1 ? 1 : 0)}`;
      if (n.kind === 'markdown') out.push(`${pad}markdown ${lines}`);
      else if (n.kind === 'fence')
        out.push(
          `${pad}${n.language}${n.attributes ? ` [${n.attributes}]` : ''} ${lines}${n.closed ? '' : ' unclosed'}`,
        );
      else {
        out.push(`${pad}page(${n.fenceLength}) "${n.title}" ${lines}${n.closed ? '' : ' unclosed'}`);
        walk(n.children, depth + 1);
      }
    }
  };
  walk(result.children, 0);
  return out;
}
