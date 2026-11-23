# Loop log: frontend_three v2

Brief: `LOOPCODE_BRIEF_V2.md`. Method for visual and copy changes: unslop by Damir Sokolovsky (@heydamir),
https://github.com/heydamir/unslop, CC BY 4.0.

## Direction (five lines, from section 9 of the brief)

- **Product.** A testbed where a buyer's detectors watch sealed bids in repeated procurement tenders and say whether the bidders are rigging them.
- **Character.** Exact, plain, a little severe (a ledger kept by someone who checks it).
- **World.** Paper, ink, the auction floor and bench instruments.
- **Moments.** The history graph with the regulator's lens on (red where collusion is active, green where the chosen regulator caught it) and the ROC chart in the results pop-up. Everything else stays quiet.
- **Signature.** Rubber-stamp words in the mono face: ALARM, EVADED, and from M4 CAUGHT, MISSED, FALSE ALARM.

## M0 baseline (2026-11-23)

Mode: polish. The screen already has a direction, so nothing is redesigned.

**Checks.** `npx tsc --noEmit` clean. `npm test` 214 passed in 21 files. `npm run build` ok (JS 238.78 kB, CSS 13.88 kB).

**No-scroll check with a run open** (cartel run, seed 7, 4x, section 7 script):

| window | page overflow Y | page overflow X | inner scroll panel |
|---|---|---|---|
| 1280x720 | 249 px | 0 | `.bench` 793 of 656 px |
| 1440x900 | 229 px | 0 | none |
| 1920x1080 | 49 px | 0 | none |

At 1280x720 the footer (transport, evidence, tape, timeline) is below the fold and the detector rail scrolls inside itself.
The page holds 146 buttons while a run is open (about 120 are timeline cells). The empty state ("No tender is open") fits at 1280x720.
Screenshots were looked at in the browser pane but not saved to the repository.

**Audit (one line per sign, with where it lives).**

Found:
1. `styles.css:77, 146, 226` headings and legends are uppercase with tracked letters (`.bench h2`, `.drawer h3`, `.drawer .inline legend`). Slop sign: shouty labels.
2. `styles.css:90` the needle sweeps forever while a detector is "reading" (`animation: sweep ... infinite alternate`). Slop sign: pulsing element. Brief bans looping decoration.
3. `styles.css:81` `.dial` has a hard offset shadow (`3px 3px 0`); `styles.css:140` the drawer has a soft 30 px blur shadow. Brief bans drop-shadow cards.
4. `styles.css` 14 different font sizes (8, 9, 10, 11, 12, 13, 14, 15, 17, 18, 20, 21, 26, 28 px). No scale.
5. `styles.css` many spacing values off the 4 px grid (3, 5, 6, 9, 10, 14 px appear 8 to 19 times each).
6. 70 inline `style={{` props across 13 components (most in `LiveDefection.tsx` 16, `AgentScene.tsx` 10, `LiveRace.tsx` 9). Spacing and sizing live outside the stylesheet, so they cannot be audited on the grid.
7. `styles.css:93, 95, 162` stamp animation overshoots (scale 2.4 with a spring curve). Brief asks for short ease-out settles.
8. `Dock.tsx` the lens button is titled "Reveal who is in the cartel (R)" and shows a bare toggle; it does not say what it shows. Replaced in M3 and M4.

Checked and clean: no emoji, no exclamation marks, none of the banned words in non-test source; no hex or rgba values in any `.tsx` or `.ts` file (colours are tokens in `:root`); one serif plus one mono face; `prefers-reduced-motion` handled at `styles.css:184`; `:focus-visible` outline at line 47; dark theme tokens exist; copy states limits and what numbers are out of ("scored in 325 ms", "AUC 0.848 to 0.864 against 0.806 or lower").
Left alone on purpose: the ruled-ledger background gradient (`styles.css:64`) is a pattern, not a hue gradient, and the timeline hatch (`:117`) is a pattern we reuse.

**Contrast ratios (token pairs, WCAG formula, light theme).**

| pair | ratio |
|---|---|
| ink on paper | 14.47 |
| ink-2 on paper | 6.16 |
| stamp (red) on paper-3 | 5.72 |
| quiet (green) on paper | 5.02 |
| pub (blue) on paper-3 | 6.11 |
| cv on paper-3 | 4.58 |
| ours (orange) on paper-3 | 4.14 (below 4.5, so not for small text) |
| stamp vs quiet (red against green) | 1.03 |

The last row matters for M3 and M4: the existing red and green have almost the same luminance, so a colour-blind reader cannot tell them apart.
Decision: the CAUGHT highlight will use a lighter green with a distinct hatch and the word CAUGHT, and MISSED will stay a solid red tint; the pattern and the word carry the meaning, not the hue. Ratios for the final tints will be written down in M8.

**Plan for the passes** (from the audit, applied in M2 onward, not in M0): spacing and font scale (items 4, 5, 6) go with the M2 layout rewrite, because the one-screen grid changes most spacing anyway; items 1, 2, 3 and 7 are done in the same pass as M2 to keep one visual change per commit; item 8 is M3 and M4.

**Suggestions only (not doing now).** Collapse the 14 font sizes to six steps (11, 12, 14, 16, 20, 28). Move inline styles in `LiveDefection.tsx` and `AgentScene.tsx` into classes.

## Log

- M0 done: baseline, audit, direction, contrast ratios. No source files changed.
- M1 done: `src/metrics.ts` and `src/metrics.test.ts` (23 tests). Checks: tsc clean, `npm test` 237 passed in 22 files, build ok. No UI changed, so no browser pass.
  - Functions: `reading` (a detector's score, threshold and alarm after t tenders; `ANY_OURS` takes the largest score-minus-threshold margin of our four and alarms if any alarms), `scoredTenders`, `confusion`, `rates`, `auc` (rank method, ties half), `rocCurve` (one point per distinct score, plus the detector's own operating point), `runRecord`, `ledgerRates`.
  - Undefined values are `null`, never 0 or NaN: a rate with no collusive (or no honest) tenders, an AUC with one class, an operating point when a rate is undefined.
  - Hand-computed cases in the tests: AUC 1 (perfect), 0 (inverted), 0.5 (constant), 0.875 (ties), null (one class, empty); TP 2, FN 1, FP 1, TN 1 on tenders 10 to 14 giving TPR 2/3 and FPR 1/2; ROC points and AUC 5/6, checked against the trapezoid area; any-of-four margin 0.9 - 0.7 = 0.2 beating -0.3, -0.5 and 0.0.
  - Corrected while writing the tests: my first hand count for the ROC example said 4/6; recounting the six pairs gives 5/6, and the trapezoid area confirms it. The code was right, the expectation was wrong.
  - Decision: the market-level ledger verdict is each detector's alarm after the last scored tender, and a run in which a detector never scored is skipped for that detector. Section 4 of the brief did not say, so this is the call.
