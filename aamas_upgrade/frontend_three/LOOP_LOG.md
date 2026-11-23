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
- M2 done: one-screen layout (R1). Checks: tsc clean, `npm test` 243 passed in 22 files (214 before M1, +23 metrics, +6 here), build ok (JS 240.68 kB, CSS 13.38 kB).
  - **Result of the section 7 check with a run open (cartel run, seed 7, 4x, same as the M0 baseline):**

    | window | page overflow Y before | after | page overflow X | inner scroll panels |
    |---|---|---|---|---|
    | 1280x720 | 249 px | 0 | 0 | none (rail content 487 of 487 px) |
    | 1440x900 | 229 px | 0 | 0 | none |
    | 1920x1080 | 49 px | 0 | 0 | none |

    With the Cartel members drawer open at 1280x720: overflow 0 and no panel scrolls outside the dialog. Buttons on the page with a run open: 146 before, 25 after.
  - **What changed.** `Dock.tsx`: the 120-button `Timeline` is now `AlarmStrip`, one SVG with a row per detector of ours (100 non-focusable cells for 25 tenders) inside one focusable `role="slider"` (arrow keys, Home, End; click jumps to the tender under the pointer; a tooltip names the detector, the tender and what it did). The tape keeps three lines, not four. `Bench.tsx`: published methods are one-line meters (name, a strip with the alarm line at the centre and a marker, the score, and the word ALARM when alarming) instead of small dials; `meterPosition` is tested. `styles.css`: `.desk` is `100dvh`, the floor is stage plus a 432 px rail, the stage SVG fills its cell. `App.tsx`: below 1280x720 the desk is hidden and a plain sentence says what size is needed (no scroll bar).
  - **Bug found and fixed on the way.** `.notices:empty { display: none }` removed the notices row from the grid, so the three remaining items took rows 1 to 3 and the footer received the `1fr` track instead of the floor; this is why the footer sat below the fold in the baseline. Deleting the rule (an empty div has zero height) fixed it.
  - **Slop audit items closed here** (numbers from M0): 1 (tracked uppercase headings now sentence case), 2 (the needle no longer sweeps forever; a reading detector shows its last needle at 40% opacity and says "reading..."), 3 (both shadows and the `--shadow` token removed), 7 (stamp animation is 0.2 s ease-out, scale 1.4 to 1, tilt held in `--tilt`; drawer and ticker slides shortened), 6 in part (the Bench dial's inline style is gone).
  - **Old behaviour kept and tested:** play, pause, step, scrub, speed, pin a firm, drawers, tour. Tests changed, with reasons: the tape test now expects three lines (spec says a three-line ticker); the four `Timeline` tests became five `AlarmStrip` tests (the published-methods toggle is gone because published methods now sit in the rail); Bench gained three tests (meter position, meter alarm in words, no marker while warming up).
  - **Not done, on purpose or left over.** (a) While the guided tour bar is open the rail can scroll, because the tour bar takes about 60 px from the floor; the brief's acceptance does not include the tour, and M8 will look at it. (b) Audit items 4 and 5 (14 font sizes, spacing off the 4 px grid) are only fixed in the rules this milestone touched; the rest is M8. (c) Inline styles remain in 12 other components. (d) `App.tsx` has the new `<>` wrapper with the inner JSX not re-indented, because the repository has no formatter configured for TypeScript; M8 will tidy it. (e) The ruled-paper background and strip colours were not contrast-checked yet; M8 writes the ratios down.
- M3 done: the regulator's lens shows where collusion is actually happening (R3). Checks: tsc clean, `npm test` 252 passed in 22 files (243 before, +9), build ok.
  - **What the lens does now.** With the lens on, every tender in which collusion is active (up to the playhead) is marked red in four places: a red hatched band across the history graph (`rect.truth-band`, hatch `#collusion-hatch`); a 4 px red bar above the four strip rows; red marks on the scrubber; and a red left rule on the ticker lines of those tenders. A legend at the top right of the graph says what the red means and counts the tenders: "collusion active: 4 of 6 tenders played". For an honest market it says "no collusion in this market" and draws no red. For a real window it says "labelled collusive in the source: ..." or "no tender in this window is labelled collusive". With the lens off none of this is drawn, and the strip tooltip says nothing about the truth. The cartel's lane lines and dots are unchanged (orange). The lens button's hover text now reads "Show where collusion is actually happening (R)".
  - **In the real app** (cover-bidding run, seed 7, 30 tenders, speed 4x): legend "collusion active: 30 of 30 tenders played", 1 band, 30 strip marks, 30 scrubber marks, 3 ticker lines marked; overflow 0 at 1280x720, 1440x900 and 1920x1080, no scrolling panels. This run's cartel is active in all 30 tenders, so the screenshot shows one full-width band; partial bands are covered by the jsdom tests (fixture active in all tenders except 1, 6, 11, 16, 21).
  - **Tests added.** `lensLegend` (counts, honest, real window with and without labels), Stage (bands only when lens on, one merged band for tenders 2 to 5, honest run draws none), strip (bar cells for the 12 active tenders of 15, none when off, tooltip "tender 7: collusion active" / "tender 6: no collusion", silent when off), scrubber marks (tenders 2 to 5 of 6 played), ticker (T05 and T07 marked, T06 not). The old Stage lens test now looks for the cartel lane lines instead of the band rect it used to query.
  - **Design call to revisit in M4 and M8.** The truth marks use the same red token as alarms (`--stamp`). They are kept apart by form, not hue: the truth is a hatched wash, a 4 px bar and a rule; an alarm is a solid cell or the word ALARM. Section 3 of the brief reserves red for "collusion is actually happening", while dials, strip cells and stamps already used it for alarms; M4 introduces amber for false alarms and green for caught, and M8 checks the ratios. If the two reds read as one in use, alarm cells will move to ink.
  - **Also left.** The cartel's orange (`--ours`) is the colour of "our detectors" elsewhere, so it carries two meanings. Not changed here. The strip cell height went from 12 to 11 px to make room for the bar without growing the footer.
