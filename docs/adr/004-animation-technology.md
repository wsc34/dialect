# ADR 004: Animation technology

- Status: **accepted** at Gate 3, 2026-12-02 (D-051)
- Resolves: OQ-4
- Related: FR-65 (timing), FR-66, FR-69, FR-70, FR-71, R-03, R-08, D-041

## Context

The timing rule is locked:

- every token in a step starts together and arrives together;
- each token's speed = route length ÷ travel time;
- the next step starts only after every arrival and the hold.

The motion must work under a strict CSP and in Chromium, Firefox and WebKit. It must pause off-screen and must be replaceable by instant state changes under reduced motion.

## Spike (throwaway, 2026-12-02)

Two tokens moved on routes of different lengths (200 px and 730 px, the longer one with corners). Both had a 900 ms travel time and a shared start time. The page was served with `default-src 'none'; script-src 'self'; style-src 'self'`. The spike measured:

- the error mid-flight, against the exact point at half the route length;
- the gap between the two finish events;
- the frame times with 30 tokens moving at once.

| Engine | Technique | Error mid-flight | Finish gap | CSP violations | 30 tokens: median / worst frame |
|--------|-----------|-----------------:|-----------:|---------------:|---------------------------------|
| Chromium | CSS `offset-path` + WAAPI | 0 px | 0 ms | 0 | — |
| Chromium | WAAPI `transform` keyframes | 0 px | 0 ms | 0 | 16.7 / 16.8 ms |
| Firefox | CSS `offset-path` + WAAPI | 0 px | 0 ms | 0 | — |
| Firefox | WAAPI `transform` keyframes | 0 px | 0 ms | 0 | 4.2 / 8.3 ms (headless, not vsync-locked) |
| WebKit | CSS `offset-path` + WAAPI | 0 px | 0 ms | 0 | — |
| WebKit | WAAPI `transform` keyframes | 0 px | 0 ms | 0 | 16.0 / 17.0 ms |

These are headless engine results. A real Safari and iOS check is still planned for M5 and M7 (R-08, NFR-07).

## Options

| Option | For | Against |
|--------|-----|---------|
| **A. Web Animations API on `transform`, with keyframes at the route's corner points** | Exact constant speed: a route is a polyline, so the keyframe `offset` of each corner = distance so far ÷ total length. Keyframes can be computed at build time, so the runtime does no path maths. Works in every engine. CSP-safe. | Curved routes would need sampled points (we have none: every route is orthogonal). |
| B. CSS `offset-path` + WAAPI on `offset-distance` | Also exact, also CSP-safe | The runtime needs path strings and the CSS offset properties on SVG groups; it adds nothing over A. |
| C. `requestAnimationFrame` loop | Full control | More code. Timing and pausing become our responsibility, which is exactly R-03. |
| D. SMIL `<animateMotion>` | Declarative | Weak control API for pause, seek and step-back. Inconsistent event support. |

## Decision

**Option A.**

- **Build time** (`Timeline`, `ast.ts`): for each token, the compiler emits:
  - the corner points of its route, in layout units;
  - each corner's offset (distance so far ÷ total length);
  - the label and the destination.
- **Runtime, one step:**
  1. Create one animation per token with linear easing, `duration` = the travel time, `endDelay` = the hold, and `fill: 'forwards'`.
  2. Give all of them the **same `startTime`** on `document.timeline`.
  3. The step ends when every `finished` promise resolves. Then the destination values from the step's `after` snapshot are written.
- **Pause and resume** call `pause()` and `play()` on the step's animations. Off-screen pausing uses an IntersectionObserver (FR-70).
- **Step back and reset** cancel the running animations and write a stored snapshot, so they are instant (D-029).
- **Speed control** (FR-67) uses `updatePlaybackRate()` on every animation in the step at once.
- **Reduced motion:** no token animations are created. The step writes its `after` snapshot immediately, shows a static highlight, and still waits for the step time, so the live-region rhythm is unchanged (FR-69).

## Consequences

- The runtime is small: no geometry code, just keyframes in and promises out (helps NFR-02, FR-71).
- Every token in a step shares one clock, by construction, which addresses R-03. The cross-engine timing test (6.3.2) keeps checking it.
- If a future template introduces curved routes, the compiler samples them into more keyframes. The runtime does not change.

## Amendment (WBS 6.2.1, D-098)

The hold is not an `endDelay` on the token animations. A step has two phases on the shared clock: **travel** (the token animations, with one `startTime`), then **hold** (an animation with no keyframes, lasting the hold). The `after` state and the arrival ring are written between them, so a destination shows its new value when the token arrives (FR-63), not when the hold ends. Pause, resume, reset and the playback rate act on whichever phase is running, so nothing else changes. An empty step runs a travel-length wait and then the hold (FR-60).
