// Deliberate violation: proves the runtime bundle guard rejects an HTML sink (bundle.test.ts, A2-14).
// eslint-disable-next-line no-restricted-syntax
document.body.outerHTML = String(Date.now());
export {};
