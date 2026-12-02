/**
 * FR-72 (A1-01): adding a value kind changes only the build-time resolver (src/values.ts).
 *
 * Compiles the whole core with a mock `expr` kind merged into `ValueKinds` and checks that the
 * only type errors are in values.ts. Without the mock, the core compiles cleanly (pnpm typecheck).
 */
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/** Forward slashes on every platform. */
const slash = (path: string): string => path.split(String.fromCharCode(92)).join('/');
const srcDir = slash(fileURLToPath(new URL('../../src/', import.meta.url)));
const augment = `${srcDir}__fr72_augment.ts`;
const augmentText = `import type { SourceSpan } from './ast.js';
declare module './ast.js' {
  interface ValueKinds {
    expr: { readonly kind: 'expr'; readonly source: string; readonly span: SourceSpan };
  }
}
export {};
`;

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? sources(`${dir}${e.name}/`) : e.name.endsWith('.ts') ? [`${dir}${e.name}`] : [],
  );
}

function errorFiles(withMock: boolean): string[] {
  const options: ts.CompilerOptions = {
    strict: true,
    exactOptionalPropertyTypes: true,
    noUncheckedIndexedAccess: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    lib: ['lib.es2022.d.ts', 'lib.dom.d.ts'],
    noEmit: true,
    skipLibCheck: true,
    types: [],
  };
  const host = ts.createCompilerHost(options);
  const read = host.readFile.bind(host);
  const exists = host.fileExists.bind(host);
  const get = host.getSourceFile.bind(host);
  host.readFile = (f) => (slash(f) === augment ? augmentText : read(f));
  host.fileExists = (f) => slash(f) === augment || exists(f);
  host.getSourceFile = (f, v, ...rest) =>
    slash(f) === augment ? ts.createSourceFile(f, augmentText, v) : get(f, v, ...rest);
  const roots = [...sources(srcDir), ...(withMock ? [augment] : [])];
  const program = ts.createProgram(roots, options, host);
  return [
    ...new Set(
      ts
        .getPreEmitDiagnostics(program)
        .map((d) => (d.file ? slash(d.file.fileName).replace(srcDir, '') : '(global)')),
    ),
  ].sort();
}

describe('value resolver (FR-72)', () => {
  it('the core compiles without the mock kind', () => {
    expect(errorFiles(false)).toEqual([]);
  }, 60_000);

  it('a new value kind breaks values.ts and nothing else', () => {
    expect(errorFiles(true)).toEqual(['values.ts']);
  }, 60_000);
});
