# M7 manual checks: screen readers, real Safari and iOS (WBS 8.2.2)

NFR-05 and NFR-07 ask for checks no automated test can make: a real screen reader, and real Safari on a Mac and an iPhone. This page is the script. It takes about 45 minutes and is done once, before the M7 gate, on the **live gallery**: https://wsc34.github.io/dialect/. Write the result of each step in its last column (✓, or what happened instead); the M7 audit records them.

What the automated suite already covers, so the passes below need not: axe (WCAG 2.2 AA) on every sample in both themes and three engines; keyboard operation; focus order and focus return; the accessibility tree of the outline (`e2e/a11y-platform.spec.ts`: each row owns its group through `aria-owns`, with level and expanded state, D-066); live-region text; reduced motion; 44 px touch targets; swipe-to-dismiss with real touch input in Chromium (A2-09). What is left is how real assistive technology and Apple's engine *behave* with it.

## A. NVDA with Firefox or Chrome on Windows (about 20 minutes)

NVDA is free from https://www.nvaccess.org/download/. Start it, open the browser, and use the keys given. "Says" means what NVDA should read (wording may differ a little).

| # | Page | Do | Expected | Result |
|---|------|----|----------|--------|
| A1 | Gallery index | Press **H** a few times, then **K** | Moves by headings, then links; each sample is a link with its description | |
| A2 | AQA 7517 sample | Tab to the chart | Says the focused node, e.g. "AQA 7517, button, 14 inside" | |
| A3 | (same) | Press **Enter** on the root, then Tab and Shift+Tab through the children | Each child is read with its title; the one with a page says it opens a card | |
| A4 | (same) | Open **4.7** (it has a page) | Says the dialog's name, "4.7 Fundamentals of computer organisation and architecture, dialog", and reads into it | |
| A5 | (same, card open) | Press **Escape** | The card closes; focus is back on the 4.7 node, and NVDA says so | |
| A6 | (same, card open) | In the card, reach the diagram | It is announced as a figure with a name, and a text description (the list of parts and connections) can be read with the arrow keys | |
| A7 | (same) | Press **Play** on the animation, then **Next** and **Previous** | Each step's caption is read once ("Step 1: 0 moves PC → MAR"), without having to move focus | |
| A8 | Edge cases → Deep tree | Tab into the outline tree; use **↓ ↑ → ←**, **Home**, **End** | NVDA says "tree view", then each item with its **level** and **position** ("level 2, 3 of 5"), and "expanded"/"collapsed"; → and ← open and close | |
| A9 | (same) | Press **Insert+Space** if NVDA is in browse mode, then repeat A8 in browse mode with the arrow keys | The tree is read as a nested list of items, none twice, none missing | |
| A10 | Fetch, decode and execute | Reach the two animation tabs | Read as tabs ("Fetch, tab, 1 of 2, selected"); ← and → switch, and the controls follow | |
| A11 | Any sample | Windows Settings → Accessibility → Contrast themes → turn one on; reload | Everything readable: lines, boxes, tokens and focus rings follow the theme (forced colours) | |

## B. VoiceOver with Safari on a Mac (about 10 minutes, if a Mac is available)

Turn VoiceOver on with **Cmd+F5**. "VO" means **Ctrl+Option**.

| # | Page | Do | Expected | Result |
|---|------|----|----------|--------|
| B1 | Edge cases → Deep tree | Tab into the outline tree; **↓ ↑ → ←** | VoiceOver says "outline" or "tree", each row with its level and whether it is expanded; the children of an expanded row follow it. This is the `aria-owns` structure (D-066), historically weak in VoiceOver (A2-09) | |
| B2 | AQA 7517 sample | Open 4.7 from the chart, then **Escape** | The dialog is announced; Escape closes it and focus returns to the node | |
| B3 | (same) | Play the animation | Step captions are spoken as they come | |
| B4 | Any sample | Safari's Develop menu is not needed: just scroll, open cards, switch dark mode (System Settings → Appearance) | Looks right in light and dark; nothing overlaps; no layout jump when the page loads | |

## C. Safari on an iPhone (about 15 minutes)

| # | Page | Do | Expected | Result |
|---|------|----|----------|--------|
| C1 | AQA 7517 sample | Tap through the chart to 4.7 and open it | The card is a **bottom sheet** filling the screen, with a grab handle and a Close button | |
| C2 | (same, sheet open) | **Swipe the sheet's header down** a little, and let go | The sheet follows the finger, then springs back | |
| C3 | (same) | Swipe the header down **far** | The sheet closes; the page does not scroll or bounce instead | |
| C4 | (same, sheet open) | Scroll the sheet's content | It scrolls inside the sheet; the page behind does not move | |
| C5 | Any sample | Turn the phone sideways, and back | Layout adapts; nothing is cut off | |
| C6 | AQA 7517 sample | Play the animation | It runs smoothly; Pause, Next and Previous respond to a tap | |
| C7 | (same) | Settings → Accessibility → Motion → **Reduce Motion** on; reload and open a card and play | No sliding card; the animation steps without travelling tokens | |
| C8 | (same) | Settings → Accessibility → **VoiceOver** on (triple-click the side button if set). Swipe right through the chart and open 4.7 with a double-tap | Each node is read; the card opens and is read; a two-finger "Z" (scrub) closes it | |
| C9 | (same, VoiceOver on) | Play the animation | Step captions are spoken | |

## After the checks

Anything not as expected becomes a finding in `docs/audits/M7-audit.md`, fixed before the release (WBS 8.4.2) or recorded with a reason.
