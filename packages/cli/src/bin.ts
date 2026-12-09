/** Connects `main` to the process (WBS 7.2.1). Bundled to dist/dialect.js with the assets beside it. */
import { main } from './main.js';

declare const DIALECT_VERSION: string;

process.exitCode = main(process.argv.slice(2), {
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
  cwd: process.cwd(),
  assets: new URL('./assets/', import.meta.url),
  version: DIALECT_VERSION,
});
