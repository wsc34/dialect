# Performance (NFR-04)

The budgets of NFR-04 are measured on the **stress document** (WBS 8.1.1): 300 tree nodes, 60 pages, 30 diagrams and 30 animations, generated deterministically by `e2e/support/stress.ts`. Half the diagrams, each with its animation, sit inside pages; the other half are spread down the document between long stretches of prose.

Run it with `pnpm perf` after `pnpm build`. It runs `e2e/perf/stress.spec.ts` on its own, with one worker, in Chromium, with the CPU slowed 4× for the runtime figures. It writes the figures to `e2e/.out/perf/nfr-04.json` and fails if any budget is missed. CI runs it after the other browser tests on GitHub Actions' `ubuntu-latest`, which is where the budgets apply, and keeps the JSON as the `nfr-04-figures` artifact for 90 days. Figures from other machines are a guide.

| | Figure | Budget | How it is measured |
|---|---|---|---|
| (a) | CLI build | ≤ 3 s | `dialect build stress.md`, the whole command including Node start-up; the best of three runs |
| (b) | Largest Contentful Paint | ≤ 1.5 s | The last `largest-contentful-paint` entry, 3 s after `load` |
| (b) | Total Blocking Time | ≤ 200 ms | Long tasks after First Contentful Paint (time over 50 ms each), cross-checked with long animation frames' blocking time; the larger counts |
| (b) | Cumulative Layout Shift | ≤ 0.1 (A2-15, D-122) | The largest session window of layout shifts without recent input |
| (c) | Click to card visible | ≤ 100 ms | From the click's timestamp to the frame after the dialog is open with its content, over three cards; the slowest counts |
| (c) | Interaction to Next Paint | ≤ 200 ms | The longest Event Timing interaction while opening and closing cards and stepping an animation in a card |
| (d) | Frame rate while animating | median ≥ 55 fps | `requestAnimationFrame` intervals for 3 s after Play |
| (d) | Long tasks while animating | none over 50 ms | Long tasks and long animation frames in the same 3 s |
| (e) | Laziness | nothing early | On load: no card is built; only diagrams within 200 px of the viewport have started; an animation has started only with its diagram |

## Figures

CI (`ubuntu-latest`, Chromium, CPU 4× slower), the reference machine. The first row is WBS 8.1.1, before the fix; the second is CI after WBS 8.1.2; the third the development machine (Windows 11), as a guide:

| | Build | LCP | TBT | CLS | Click to card | INP | Median fps | Longest task animating | Started on load |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| CI, 8.1.1 | 227 ms | 616 ms | 23 ms | 0.197 | 57 ms | 64 ms | 59.9 | 0 ms | 1 of 15 diagrams, 1 of 30 animations |
| CI, 8.1.2 | 241 ms | 208 ms | 35 ms | **0.040** | 50 ms | 120 ms | 59.9 | 0 ms | 1 of 15 diagrams, 1 of 30 animations |
| Local, 8.1.2 | 242 ms | 184 ms | 0 ms | **0.049** | 43 ms | 56 ms | 59.9 | 0 ms | 1 of 15 diagrams, 1 of 30 animations |

**Layout shift (A2-15, WBS 8.1.2, D-122).** The shift was the tree: its static list is fully expanded (FR-93), 300 nodes tall, until the runtime turns it into a chart, and everything below moved up. Now, when scripting is on, the stylesheet starts each tree and card page in about the shape the runtime will give it: a chart shows its root and first level, an outline the levels its `open=` depth shows (1 to 3), and a card page is hidden. Nothing changes without scripting or in print. Two safeguards keep content from being hidden for good: an element whose start fails is marked `data-dl-failed` and shows in full (A2-03), and if the runtime never runs at all (it sets `dl-js` on `<html>` when it starts), everything shows after 4 s. `e2e/prestart.spec.ts` checks all four cases in the three engines. CLS is now gated at 0.1, Core Web Vitals' "good".
