// Deliberate violation: proves the runtime bundle guard rejects an HTML sink (bundle.test.ts, A2-14).
new DOMParser().parseFromString(String(Date.now()), 'text/html');
export {};
