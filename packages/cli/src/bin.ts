/** Connects `main` to the process (WBS 7.2.1). Bundled to dist/dialect.js with the assets beside it. */
import { main } from './main.js';

declare const DIALECT_VERSION: string;

const result = main(process.argv.slice(2), {
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
  cwd: process.cwd(),
  assets: new URL('./assets/', import.meta.url),
  version: DIALECT_VERSION,
});

if (typeof result === 'number') {
  process.exitCode = result;
} else {
  // --watch: run until interrupted.
  result.ready.catch((error: unknown) => {
    const code = (error as { code?: unknown }).code;
    const why = code === 'EADDRINUSE' ? 'the port is in use; try --port <another>' : String(error);
    process.stderr.write(`dialect: error: cannot start the preview server: ${why}\n`);
    void result.close().finally(() => process.exit(2));
  });
  process.once('SIGINT', () => void result.close().finally(() => process.exit(0)));
}
