// Deliberate violation: proves the runtime bundle guard rejects an HTML sink (bundle.test.ts, A2-14).
document.body.setHTMLUnsafe(String(Date.now()));
export {};
