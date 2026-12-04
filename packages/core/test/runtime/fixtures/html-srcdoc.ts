// Deliberate violation: proves the runtime bundle guard rejects an HTML sink (bundle.test.ts, A2-14).
document.createElement('iframe').srcdoc = String(Date.now());
export {};
