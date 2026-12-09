# Performance (NFR-04)

The budgets of NFR-04 are measured on the **stress document** (WBS 8.1.1): 300 tree nodes, 60 pages, 30 diagrams and 30 animations, generated deterministically by `e2e/support/stress.ts`. Half the diagrams, each with its animation, sit inside pages; the other half are spread down the document between long stretches of prose.

Run it with `pnpm perf` after `pnpm build`. It runs `e2e/perf/stress.spec.ts` on its own, with one worker, in Chromium, with the CPU slowed 4× for the runtime figures. It writes the figures to `e2e/.out/perf/nfr-04.json` and fails if any budget is missed. CI runs it after the other browser tests on GitHub Actions' `ubuntu-latest`, which is where the budgets apply, and keeps the JSON as the `nfr-04-figures` artifact for 90 days. Figures from other machines are a guide.

| | Figure | Budget | How it is measured |
|---|---|---|---|
| (a) | CLI build | ≤ 3 s | `dialect build stress.md`, the whole command including Node start-up; the best of three runs |
| (b) | Largest Contentful Paint | ≤ 1.5 s | The last `largest-contentful-paint` entry, 3 s after `load` |
| (b) | Total Blocking Time | ≤ 200 ms | Long tasks after First Contentful Paint (time over 50 ms each), cross-checked with long animation frames' blocking time; the larger counts |
| (b) | Cumulative Layout Shift | recorded (A2-15) | The largest session window of layout shifts without recent input |
| (c) | Click to card visible | ≤ 100 ms | From the click's timestamp to the frame after the dialog is open with its content, over three cards; the slowest counts |
| (c) | Interaction to Next Paint | ≤ 200 ms | The longest Event Timing interaction while opening and closing cards and stepping an animation in a card |
| (d) | Frame rate while animating | median ≥ 55 fps | `requestAnimationFrame` intervals for 3 s after Play |
| (d) | Long tasks while animating | none over 50 ms | Long tasks and long animation frames in the same 3 s |
| (e) | Laziness | nothing early | On load: no card is built; only diagrams within 200 px of the viewport have started; an animation has started only with its diagram |

## Figures

Development machine (Windows 11, Chromium, CPU 4× slower), 2026-12-09, for orientation; CI's figures go into the release audit:

| Build | LCP | TBT | CLS | Click to card | INP | Median fps | Longest task animating | Started on load |
|---:|---:|---:|---:|---:|---:|---:|---:|---|
| 241 ms | 516 ms | 0 ms | **0.204** | 39 ms | 56 ms | 59.9 | 0 ms | 1 of 15 diagrams, 1 of 30 animations |

**Layout shift (A2-15, D-121).** NFR-04 sets no budget for CLS, so it is recorded, not gated. The shift is the tree: its static list is fully expanded (FR-93), 300 nodes tall, until the runtime turns it into a chart, and the content below moves up. WBS 8.1.2 works on it; Core Web Vitals call 0.1 or less "good".
