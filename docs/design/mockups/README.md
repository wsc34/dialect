# Mock-ups (WBS 1.2.7)

Open `index.html` in a browser. It shows light and dark side by side. To rebuild it, run `node docs/design/mockups/build-mockups.mjs`.

It shows these frames, all from the AQA 7517 reference sample:

1. The tree, with node 4.7 clickable and focused. Branch 4.6 is illustrative content added to show nesting and collapse.
2. The card opened from 4.7, with prose, the table, and the CPU diagram in its start state.
3. A mid-animation frame: step 2, half-way, with `0` and `read` the same fraction along routes of different lengths.
4. The same step on arrival: the highlight ring and fill, and the badge updated.

These are static mock-ups, not production code. `mockups.css` is the starting point for WBS 3.1.1.

## Issues found in review, and where each is fixed

| Issue | Fix | WBS |
|-------|-----|-----|
| Wire arrows between adjacent elements are cramped (16 px gap) | The bus template uses a gap of at least 24 px wherever a wire joins two elements | 5.2.1 |
| ✓ and ✗ fall back to another font (not in the serif subset) | Add U+2713 and U+2717 to the subsets, or set symbols in the UI font | 4.1.1 |
| Inside a card, the diagram scales down (labels about 11 px) | Never scale diagrams below 1:1: the card widens towards 960 px (D-022), or the diagram scrolls | 3.3.5, 5.3.1 |
| The PC value badge sits close to the PC → MAR wire | Badge placement avoids wires and arrowheads; include it in the overlap tests | 5.2.3 |
