// Dead-export check (NFR-10, M1 audit A1-13). Lists exports from packages/core/src that no
// other file imports: not the source, the unit tests or the browser tests. The public entry
// points are exempt: everything they export is API. Uses the TypeScript compiler API, so it
// needs no extra dependency. Run with `--self-test` to prove it finds a planted dead export.
import { readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'packages/core/src');
const ENTRIES = new Set([join(src, 'index.ts'), join(src, 'runtime/index.ts')].map(norm));

function norm(p) {
  return resolve(p).replaceAll('\\', '/').toLowerCase();
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (name === 'node_modules' || name === 'dist' || name === '__snapshots__') continue;
    if (statSync(path).isDirectory()) walk(path, out);
    else if (/\.tsx?$/.test(name) && !name.endsWith('.d.ts')) out.push(path);
  }
  return out;
}

/** Returns "file: name" for every dead export, given extra in-memory files for the self-test. */
export function deadExports(extra = {}) {
  const files = [
    ...walk(src),
    ...walk(join(root, 'packages/core/test')),
    ...walk(join(root, 'e2e')),
    ...Object.keys(extra),
  ];
  const options = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    allowJs: false,
    noEmit: true,
    skipLibCheck: true,
  };
  const host = ts.createCompilerHost(options);
  const read = host.readFile.bind(host);
  const exists = host.fileExists.bind(host);
  const getSource = host.getSourceFile.bind(host);
  host.readFile = (f) => extra[resolve(f)] ?? read(f);
  host.fileExists = (f) => resolve(f) in extra || exists(f);
  host.getSourceFile = (f, lang, ...rest) =>
    resolve(f) in extra ? ts.createSourceFile(f, extra[resolve(f)], lang) : getSource(f, lang, ...rest);
  const program = ts.createProgram(files, options, host);
  const checker = program.getTypeChecker();

  // Which names each module is asked for; `*` means all of them.
  const used = new Map();
  const want = (file, name) => {
    const key = norm(file);
    if (!used.has(key)) used.set(key, new Set());
    used.get(key).add(name);
  };
  const target = (from, spec) =>
    ts.resolveModuleName(spec, from, options, host).resolvedModule?.resolvedFileName;

  for (const sf of program.getSourceFiles()) {
    if (sf.isDeclarationFile || sf.fileName.includes('node_modules')) continue;
    const visit = (node) => {
      if (
        (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
        node.moduleSpecifier &&
        ts.isStringLiteral(node.moduleSpecifier)
      ) {
        const file = target(sf.fileName, node.moduleSpecifier.text);
        if (file) {
          if (ts.isImportDeclaration(node)) {
            const clause = node.importClause;
            if (clause?.name) want(file, 'default');
            const bindings = clause?.namedBindings;
            if (bindings && ts.isNamespaceImport(bindings)) want(file, '*');
            if (bindings && ts.isNamedImports(bindings)) {
              for (const el of bindings.elements) want(file, (el.propertyName ?? el.name).text);
            }
          } else if (!node.exportClause || ts.isNamespaceExport(node.exportClause)) {
            want(file, '*');
          } else {
            for (const el of node.exportClause.elements) want(file, (el.propertyName ?? el.name).text);
          }
        }
      }
      // Dynamic import('…') of a module: count it as using everything.
      if (
        ts.isCallExpression(node) &&
        node.expression.kind === ts.SyntaxKind.ImportKeyword &&
        node.arguments[0] &&
        ts.isStringLiteral(node.arguments[0])
      ) {
        const file = target(sf.fileName, node.arguments[0].text);
        if (file) want(file, '*');
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }

  const dead = [];
  const srcRoot = norm(src);
  for (const sf of program.getSourceFiles()) {
    const key = norm(sf.fileName);
    if (!key.startsWith(srcRoot) || ENTRIES.has(key) || sf.isDeclarationFile) continue;
    const asked = used.get(key) ?? new Set();
    if (asked.has('*')) continue;
    const symbol = checker.getSymbolAtLocation(sf);
    if (!symbol) continue;
    for (const exp of checker.getExportsOfModule(symbol)) {
      if (!asked.has(exp.name))
        dead.push(`${sf.fileName.slice(root.length + 1).replaceAll('\\', '/')}: ${exp.name}`);
    }
  }
  return dead.sort();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--self-test')) {
    const planted = resolve(src, '__dead_export_probe.ts');
    const found = deadExports({ [planted]: 'export const unusedProbe = 1;\n' });
    if (!found.some((d) => d.endsWith('__dead_export_probe.ts: unusedProbe'))) {
      console.error('dead exports: self-test FAILED (a planted dead export was not found)');
      process.exit(1);
    }
    console.log('dead exports: self-test passes');
  }
  const dead = deadExports();
  if (dead.length) {
    console.error(
      `dead exports: ${dead.length} found (export them from an entry point, use them, or remove them)`,
    );
    for (const d of dead) console.error(`  ${d}`);
    process.exit(1);
  }
  console.log('dead exports: none');
}
