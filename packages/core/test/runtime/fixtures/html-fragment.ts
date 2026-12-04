// Deliberate violation: proves the runtime bundle guard rejects an HTML sink (bundle.test.ts, A2-14).
document.createRange().createContextualFragment(String(Date.now()));
export {};
