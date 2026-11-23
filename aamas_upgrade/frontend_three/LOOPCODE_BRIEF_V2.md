# Loop-coding brief v2: one-screen Auction Desk with a regulator's lens and run results

Standing instructions for an iterative coding loop. Every iteration: read this file, pick the first unchecked
milestone in section 6, build it, verify it, log it, repeat. If anything here conflicts with `CLAUDE.md`, `CLAUDE.md` wins.

## 0. Start the loop

Paste this as the loop prompt:

> Read `aamas_upgrade/frontend_three/LOOPCODE_BRIEF_V2.md` and do the next unchecked milestone in section 6. Write the
> test first, build it, run the checks in section 7, look at the result in the browser at the three window sizes,
> append to `aamas_upgrade/frontend_three/LOOP_LOG.md`, tick the milestone, commit locally. Stop when every milestone
> is ticked or when a rule in section 8 says to ask.

Goal line (for `/goal`):

> All five requirements in `LOOPCODE_BRIEF_V2.md` are met in `aamas_upgrade/frontend_three`: `npx tsc --noEmit`, `npm test`
> and `npm run build` pass, the no-scroll check in section 7 returns zero overflow at 1280x720, 1440x900 and 1920x1080,
> and the run-results popup has been exercised on one collusive run, one honest run and one real-tender window.

Note on sources: the reel itself was not watched (it needs an Instagram login). It is based on Damir Sokolovsky's Unslopping
series on X, and section 9 is taken from his open-source `unslop` skill instead.

## 1. What to change, in the user's words

1. Fit the whole frontend in one window: no scrolling to see any part of the main screen.
2. Add the AUC of every detector under a section called **All about the detectors studied**.
3. Change the regulator's lens so it shows a **red highlight when collusion is actually happening**.
4. In the lens, add a **green highlight wherever the chosen regulator correctly catches collusion**, and let the user
   **choose which regulator's result to see** at the end of each run.
5. After every run, show **pop-ups with the important graphs**, interactive: **true positive and false positive rates**
   and an **AUC graph** comparing several detectors.

Non-goals: new backend features, a new design concept, a chart library, changes to `aamas_upgrade/frontend` or
`aamas_upgrade/frontend_focused` (they stay as they are), pushing to GitHub.

## 2. What already exists (do not rebuild it)

Work only in `aamas_upgrade/frontend_three` (React 18, TypeScript, Vite, vitest, no chart library; all charts are
hand-written SVG). Backend routes you can use, all running at `http://localhost:8000` when you start
`python -m uvicorn aamas_upgrade.backend.app:app --port 8000` from the repository root:

| need | where it is |
|---|---|
| the market and its ground truth | `run.market.truth.active[t]` (collusion active in tender t), `.members`, `.collusive` |
| every detector's score after t tenders | `run.scores[t][detector] = {score, threshold, alarm}`, t from 10 to the last tender |
| simulated macro AUC of all 13 detectors | `GET /api/scoreboard` -> `simulated_macro_auc` |
| real-tender AUC (Italy, Brazil, Japan), when the files exist | `GET /api/real/summary` -> `scores["<detector>|<country>"]` |
| what each detector is and whether it learns | `FACTS` in `src/DetectorsPanel.tsx` |

Current files that matter: `App.tsx` (layout and menus), `Stage.tsx` (the desk and the history graph, which already draws
bands from `activeBands(truth.active, playhead)` when `lens` is on), `Bench.tsx` (detector dials), `Dock.tsx` (transport,
tape, timeline of 120 buttons), `Evidence.tsx`, `Drawers.tsx` (the `Drawer` component), `store.ts` (the `lens` flag and the
runs), `logic.ts` (pure functions), `styles.css` (the paper-and-ink theme).

Facts you must respect: detectors score only from the 10th tender, so tenders 1 to 9 are unscored. A market-level alarm
after t tenders is not a per-tender verdict. The alarm thresholds are set for 5 percent false alarms on simulated honest
markets and do not carry over to real tenders (most detectors alarm on 80 to 100 percent of real windows).

## 3. Remove the AI slop (do this first, and keep doing it)

The test: nobody should be able to say "that is a default AI dashboard".

**Visual (keep the existing concept, a sealed-bid ledger with detectors as bench instruments)**
- Banned: gradients, glassmorphism, glow, drop-shadow cards, emoji or icon sets as decoration, rounded pill buttons, a hero
  block, rainbow palettes, pie charts, centred marketing copy.
- Hard edges, hairline rules, stamps, tabs, a monospaced face with tabular numerals for every number, one serif for text.
  Colours come only from the CSS variables in `styles.css`; add variables, never inline hex.
- New colours have one meaning each: red = collusion is actually happening; green = the chosen regulator caught it;
  amber with diagonal hatch = false alarm (alarm while no collusion). Red and green are hard to tell apart for many people,
  so every highlight also carries a pattern and a word (CAUGHT, MISSED, FALSE ALARM) and passes a luminance difference
  check (write down the contrast ratios in the log).
- Motion: short ease-out settles; no looping decoration; honour `prefers-reduced-motion`.

**Copy (every string the user reads)**
- Plain and specific, like a lab notebook: "Tender 14: collusion active, full_gbm alarmed (caught)." Sentence case, no
  exclamation marks, no emoji, no "AI-powered".
- Banned words: seamless, powerful, leverage, unlock, insights, dive into, robust (as praise), comprehensive,
  cutting-edge, delightful, effortless, supercharge.
- Say what a number is and what it is out of: "7 of 11 collusive tenders caught", never a bare "64%".
- State limits where the number is shown, in one short sentence.

**Code**
- No dead code, unused exports, unused props or commented-out blocks; delete instead of disabling.
- No comment that restates the line below it; comments say why.
- No `any`, no premature options or config objects, no helper used once, no copy-pasted blocks.
- Tests check behaviour and hand-computed numbers, not snapshots or "renders without crashing".
- No invented data anywhere: every number on screen comes from the API or from a function of `run`.

Milestone M0 is a slop audit: list every user-facing string in `src/` (search the JSX for text) and every banned pattern
above, rewrite or delete them, and record the before and after in `LOOP_LOG.md`.

## 4. Definitions (put these in `src/metrics.ts` as pure functions, with tests)

For one run and one detector `d`, over the scored tenders t = 10..T:
- label `y[t]` = `truth.active[t-1]`; prediction `p[t]` = `run.scores[t][d].alarm`.
- true positive: y and p; false negative: y and not p; false positive: not y and p; true negative: neither.
- TPR = TP / (TP + FN); FPR = FP / (FP + TN). If a denominator is 0 the value is `null` and the screen says "no collusive
  tenders in this run" or "no honest tenders in this run". Never show 0 or NaN for an undefined rate.
- ROC: sweep a threshold over `run.scores[t][d].score` for the scored tenders; AUC by the rank (Mann-Whitney) method with
  average ranks for ties. If the run has only one class, AUC is `null` and the screen says why. Mark the detector's own
  operating point (its alarm threshold) on its curve.
- "Any of our four" is a pseudo-detector: alarm if any of `full_gbm`, `previous`, `stat_auc`, `rl_screens` alarms; its score
  is the largest of their score-minus-threshold margins. Say so on screen.
- Across runs (the session ledger): one record per finished run with the market-level final alarm of each detector and
  whether the market is collusive; TPR = collusive runs alarmed / collusive runs; FPR = honest runs alarmed / honest
  runs. Show the counts.
- The logged macro AUC (simulated) and the real-tender AUC are different quantities from the per-run AUC. Never put them on
  one axis without labels saying which is which.

Hand-compute at least these cases in tests: a perfect detector (AUC 1), an inverted one (AUC 0), constant scores (AUC 0.5),
ties, a one-class run (null), a run with all 20 tenders unscored (empty), and the "any of four" margin rule.

## 5. Requirements, with acceptance criteria

**R1. One screen.** Below the masthead the screen is three regions: the desk (history graph and sealed bids), a detector
rail, and one footer row. Replace the 120 timeline buttons with a single SVG strip of four rows (one per detector of ours)
with one focusable group and a tooltip; put the tape in a three-line ticker in the footer row; show the nine published
detectors as a compact strip (name and a one-line needle), not full dials. Use `100dvh`. Supported window: 1280x720 and
larger; smaller shows a plain message, not a scroll bar. Drawers and pop-ups may scroll inside their own body only.
Accept when the check in section 7 reports zero overflow at 1280x720, 1440x900 and 1920x1080 with a run open, the setup
drawer open, and the results pop-up open.

**R2. "All about the detectors studied".** A masthead button with exactly this label opens a full-window panel (not a
scrolling page): a table of all 13 detectors with whose (ours or credited), learns or fixed rule, one line on how it works
(reuse `FACTS`), simulated macro AUC, and real AUC for Italy, Brazil and Japan (a dash when not run or when the real files
are absent), sorted by simulated AUC with a toggle to sort by a real country. Beside it, a horizontal bar chart of the
simulated AUC with the chance line at 0.5. Add the CV screen as its own row, real columns only, labelled published and
credited. No number is typed into the source. Accept when changing a value in the API fixture changes the screen.

**R3. Regulator's lens shows the truth.** With the lens on, every tender in which collusion is actually active is tinted red:
the history graph bands, the strip, the ticker lines and the scrubber. Keep the ringed cartel firms. With the lens off,
nothing about the truth is shown. For real windows the tint means "labelled collusive in the source", and the legend says so.
Honest markets show no red and the lens says "no collusion in this market".

**R4. Pick a regulator, see what it caught.** Next to the lens, a selector lists the 13 detectors and "any of our four"
(default `full_gbm`), remembered for the session. With the lens on, for each scored tender: caught (collusion active and
alarm) is tinted green with a hatch and the word CAUGHT in the legend; missed (collusion active, no alarm) stays red; false
alarm (no collusion, alarm) is amber with diagonal hatch. Unscored tenders 1 to 9 are grey. The summary line under the
graph reads, for example, "full_gbm: 7 of 11 collusive tenders caught, 2 false alarms in 9 honest tenders." While a run is
playing the highlights follow the playhead; at the end they cover the whole run. Add one line of caution: "An alarm is a
market-level verdict after that many tenders, not a verdict on that tender."

**R5. Run results pop-up.** When a run finishes (playhead at the last tender and the score stream done) a dialog opens,
unless a tour is playing or booth mode is on. It has a toggle "Open after each run" (saved in `localStorage` inside
try/catch, default on) and a Close button; Escape closes it; focus returns to the lens selector. Three tabs, all
interactive, all hand-written SVG:
- *Caught and missed (this run)*: a table and small bars for all 14 regulators with TP, FP, FN, TN, TPR, FPR and the tender
  counts; clicking a row sets the regulator for the lens and closes the pop-up if "Show on the desk" is pressed.
- *ROC and AUC (this run)*: ROC curves for the regulators ticked in a legend you can toggle, the chance diagonal, each
  detector's own operating point, a tooltip with threshold, TPR and FPR on hover or arrow keys, and the per-run AUC in the
  legend (or "n/a: one class"). One sentence says it is tender-level inside one run and small.
- *Across runs*: the session ledger table (market-level TPR and FPR per detector with counts) and a bar chart comparing the
  logged simulated macro AUC with the real-tender AUC, with the per-run AUC when defined, each series labelled.
Accept when a collusive run, an honest run and a real-tender window each open a pop-up with correct numbers (check three
of them against a hand calculation from `run.scores` printed in the log), and `npm test` covers the open, close, toggle,
tab, sort and one-class cases.

## 6. Milestones (tick as you go; one commit each, local only)

- [x] M0 Slop audit and baseline (section 9 steps 1 to 3): screenshots of the current screen at 1280x720, 1440x900 and 1920x1080; test counts; the string list; the audit list; the five-line direction.
- [ ] M1 `src/metrics.ts` with the section 4 functions and their tests. No UI yet.
- [ ] M2 One-screen layout (R1): grid, footer row, SVG strip, ticker, compact published strip. The old behaviour (play, scrub, step, speed, pin a firm, drawers) still works and its tests are updated, not deleted.
- [ ] M3 The lens shows the truth (R3).
- [ ] M4 Regulator selector and the caught, missed, false-alarm tints (R4).
- [ ] M5 "All about the detectors studied" (R2).
- [ ] M6 Run results pop-up, tab 1 (R5) with the open, close and toggle behaviour.
- [ ] M7 Run results pop-up, tabs 2 and 3: ROC and AUC, session ledger, comparison chart (R5).
- [ ] M8 Polish and proof: reduced motion, keyboard path through everything, colour-blind check (write the ratios down), booth and tour suppression, README note, a final pass at all three sizes, full test run, `LOOP_LOG.md` summary.

## 7. Checks on every iteration

```bash
cd aamas_upgrade/frontend_three
npx tsc --noEmit
npm test
npm run build
```

Then serve the backend, open `http://localhost:8000/` in the browser pane, set the viewport to each size, run a market
(`Open the first tender`, speed 4x) and evaluate this in the page. All three numbers must be zero:

```js
({
  pageOverflowY: Math.max(0, document.documentElement.scrollHeight - innerHeight),
  pageOverflowX: Math.max(0, document.documentElement.scrollWidth - innerWidth),
  scrollingPanels: [...document.querySelectorAll('*')].filter(e => {
    const s = getComputedStyle(e);
    return /(auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 1 && !e.closest('[role=dialog]');
  }).length,
})
```

Also read the console for errors and warnings. The browser pane animates only while it is drawn, so take a screenshot
or wait before reading playback state. Look at the screenshot yourself: text must not overlap or be clipped.

## 8. Rules, and when to stop and ask

- Honesty: every claim on screen is backed by the data on screen. Keep the stated limits (simulated markets, small samples,
  alarm thresholds that do not carry over to real tenders). Never tune thresholds or colours to make a detector look better.
- Real tenders: the source's labels are the source's, not ours; keep the licence note. Do not show raw bids anywhere new.
- Do not weaken or delete a test to make it pass; fix the code or change the test with a stated reason in the log.
- Commit locally to the current branch only when the three checks pass. Never push. Never touch the other two frontends.
- Ask the user before: adding a dependency, changing a backend route, changing a definition in section 4, or deciding
  something in section 1 is not achievable. Otherwise decide, state the call in one line in the log, and continue.
- If a milestone fails its acceptance test three times, stop, write what you tried, and ask.

## 9. The unslop method (from Damir Sokolovsky's Unslopping series)

Source: the `unslop` skill by Damir Sokolovsky ([@heydamir](https://x.com/heydamir), repo
https://github.com/heydamir/unslop, licence CC BY 4.0, so keep this credit in any copy). This section paraphrases its
method; the reel itself was not watched. If the skill is installed (`claude plugin marketplace add heydamir/unslop`,
then `claude plugin install unslop@heydamir`), run `/unslop` on the screen as part of M0 and M8. If it is not, follow the
steps below by hand. Where this section and section 3 differ, the stricter rule wins.

**Mode.** The current screen already has a direction (paper and ink, the auction desk), so this is polish mode: fix what the
audit finds, keep the palette, type and layout concept, and put bigger ideas in the log as suggestions, not changes. If the
audit finds no slop in a part of the screen, say so and leave it alone.

**Steps for M0 and again for M8**
1. Look at the real screen in the browser at the three sizes. Judge what is rendered, not only the code.
2. Audit: one line per sign of slop, with where it lives (file and selector).
3. Write the direction in five lines and keep them at the top of `LOOP_LOG.md`: product (one plain sentence), character
   (two or three concrete words; "clean, modern, sleek, minimal, premium" are not allowed), world (paper, ink and the
   auction floor), moments (the one or two places that carry colour: the history graph with the lens, and the results
   ROC), signature (one detail used consistently; the stamp words CAUGHT, MISSED and FALSE ALARM).
4. Fix in nine passes, each finished across the whole screen before the next, in this order: spacing, colour, icons, copy,
   type, layout, details, visuals, motion.
5. Re-render and compare against the audit list; anything left gets fixed. Render at most three times per pass round.
6. Report per pass what changed, in a few lines.

**Rules that matter most here**
- Spacing: everything on a 4px grid; same thing, same size (all rows in a list share one height and gap); space inside a
  group smaller than between groups; things line up (numbers right-aligned in one column); remove one-off values such as
  13px. Measure the detector rail and the footer row after the pass, since the one-screen layout breaks spacing first.
- Colour: neutrals from one tinted ramp; three text roles (primary, secondary, muted); one accent used rarely; the rich
  colour lives in the moments. Red, green and amber are semantic and carry only the meanings in section 3. Accent text
  needs 4.5:1 contrast. Borders are hairlines. No hue-to-hue gradients, glows, coloured shadows or blobs.
- Icons: if any are used, one set, one size, one stroke, colour from a text role, none that add nothing. No emoji.
- Copy: no exclamation marks, no greeting headlines, short labels ("Search", not "Search anything..."), a change says what it
  compares to, headings, labels and buttons end without a period (paragraphs keep theirs), no hype words, no claim that
  cannot be checked, mock data never used (this project shows real data only).
- Quiet chrome: navigation, buttons and text stay neutral; the richness goes into the history graph and the results charts,
  not the frame around them.
- Do not change a good part of the screen just to make it different.

## 10. Done means

All milestones ticked; the goal line in section 0 is true; `LOOP_LOG.md` has one entry per milestone with the checks run,
the numbers observed and anything left undone; and a short list of what the user should look at first.
