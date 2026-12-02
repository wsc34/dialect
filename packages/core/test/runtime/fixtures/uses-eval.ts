// Deliberate violation: proves the runtime bundle guard rejects eval (bundle.test.ts).
// eslint-disable-next-line no-eval
export const x = eval('1');
