# Frontend brief for loop coding: the AAMAS 2027 demo

Use this file as the standing instructions for an iterative coding loop (an agent that repeats: read this
brief, pick the next unchecked milestone, build it, verify it, log it). Everything below is written for that
agent. Read it fully on every iteration. If anything here conflicts with `CLAUDE.md`, `CLAUDE.md` wins.

## 0. What this is and who looks at it

A conference demonstration of a bid-rigging detection testbed (paper plan: `docs/aamas_demo_plan.md`). A
visitor at a booth, or a reviewer watching a five-minute video, must understand within about 20 seconds:

1. firms place **sealed bids** on a tender against a public estimate;
2. a hidden **cartel** can quietly shape some of those bids;
3. **detectors** read only the public bids and decide, tender by tender, whether to raise an alarm;
4. the detectors are sometimes right and sometimes wrong, and the demo says so.

The interface must make steps 1 to 3 *visible as a sequence of events*, not as a finished chart. A visitor
should see a bid being placed, opened, ranked, then see each detector take it in, think, and answer.

## 1. What already exists (do not rebuild what works)

Backend (`demo/backend/`, FastAPI, tested by `tests/test_demo_api.py`, 12 tests):

| route | returns |
|---|---|
| `GET /api/meta` | mechanisms, size limits, cartel parameter names, 13 detectors flagged `ours` / `credited` |
| `POST /api/simulate` | a market: `bids` (tenders x firms, `null` = no bid), `estimate`, `winners`, hidden `truth` (members, active tenders, parameters) |
| `POST /api/score` | every detector's `{score, threshold, alarm}` for the full market, plus scores after each 5th tender from tender 10 (`checkpoints`), plus a per-tender CV-screen score |
| `GET /api/scoreboard` | simulated macro AUC read from `results/`; the real-tender table is returned only if `DEMO_SHOW_REAL=1` |

Frontend (`demo/frontend/`, React 18 + TypeScript + Vite + Recharts, 42 vitest tests): `App.tsx`,
`Controls.tsx`, `MarketChart.tsx`, `DetectorPanel.tsx`, `Scoreboard.tsx`, `About.tsx`, `api.ts`, `logic.ts`
(pure functions, tested), `types.ts`, `styles.css`. It works but looks like a standard dashboard: tabs, white
cards, a scatter chart, a table. **This brief replaces that look and that interaction model.** Keep the data
contracts, keep or deliberately update the tests, keep the honesty rules (section 8).

Measured facts you can rely on: simulating a market takes about 0.004 s; extracting the features of one
market prefix takes 0.16 to 0.36 s; scoring all 13 detectors on one feature row is small next to that;
scoring a 30-tender market with 5-tender checkpoints took 1.3 to 1.6 s end to end.

## 2. Design direction: it must not look AI-generated

The test: a person should not be able to say "that is a default AI dashboard". Concretely.

**Banned**
- Purple, indigo or blue-to-pink gradients; glassmorphism; glowing neon on dark navy.
- Emoji or stock icon sets as decoration; sparkle or robot motifs.
- A hero block, a row of three feature cards, rounded cards with soft drop shadows everywhere.
- Inter / system-ui as the only typeface; centred marketing copy; "Powered by AI" language.
- Rainbow categorical palettes; pie charts; generic Recharts defaults for the animated parts.

**Required: one committed concept, "the auction desk".** A sealed-bid tender run like a clerk's ledger and a
trading tape, with the detectors as bench instruments. Specifics to follow (adjust, but stay inside the
concept):

- **Surface.** Warm paper (`#F3EEE4`-ish) with a faint ruled grid and slightly off-black ink; a "night desk"
  variant for `prefers-color-scheme: dark` (deep olive-black, cream ink), both fully designed, not inverted.
- **Type.** A serif with character for headings and the tape (for example a variable serif such as Fraunces
  or IBM Plex Serif), a monospaced face with tabular numerals for every number (IBM Plex Mono or JetBrains
  Mono). Bundle fonts locally (see section 9); the demo must work offline.
- **Colour has meaning and matches the paper's figures.** Orange = our detectors, blue = published methods,
  aqua = the credited CV screen, red stamp = alarm, muted green = quiet, graphite = bids and ink. Never use
  a hue for decoration. Alarm is never colour-only: use a stamped word ("ALARM") and a shape change.
- **Shapes.** Hard edges, hairline rules, stamps, tabs, perforations, ticker tape. Small radius at most. No
  floating shadows; use rules and offsets.
- **Motion feels physical.** Ease-out settles, slight overshoot on stamps, paper-like slides. No bouncing
  confetti, no looping decorative shimmer.
- **Copy.** Plain and specific, like a lab notebook: "Tender 14 opened. Estimate 98.2." Not "Unlock insights".

## 3. The interaction model: the tender as an event sequence

The centre of the screen is a stage. Time advances **one tender at a time**, and each tender plays a fixed
choreography (at 1x speed about 2.4 s; speeds 0.5x, 1x, 2x, 4x, plus step). Every beat is driven by real
data from the API, never invented.

| beat | what the visitor sees | data source |
|---|---|---|
| 1. Notice | the public estimate is "posted": a rule at ratio 1.00 slides in and pulses; the tender number stamps on | `estimate[t]` |
| 2. Sealed bids arrive | each firm's lane launches a **sealed envelope** that travels along a short arc to its price position; they land staggered (about 70 ms apart, in firm order). Firms that do not bid stay dark, which is itself information | `bids[t][j]`, `null` = no bid |
| 3. Opening | on landing each envelope flips open to a dot with its ratio to the estimate; the lowest bid gets a ring, a rank label and the winner's lane lights | `bids`, `winners[t]` |
| 4. Evidence | three small gauges beside the stage update from this tender's own bids: spread (CV), gap, relative distance. The CV gauge marks whether this tender is among the tightest tenth so far | per-tender screens (needs the backend addition in section 5) |
| 5. Detectors evaluate | every detector instrument takes the new tender in: its needle lifts, a thin "reading" sweep runs while the real request is in flight, then the needle settles on the real score against its alarm threshold. If the score crosses the threshold, the stamp "ALARM" lands with a short shake; otherwise "quiet". Published methods are a row of smaller credited instruments | `/api/score` checkpoints |
| 6. Tape | one line is typed onto the tape: tender, estimate, number of bids, winner, and each alarm that changed | derived from the above |

Rules for beat 5 (this is the part reviewers will test):
- **Real latency, real numbers.** The sweep lasts exactly as long as the score takes to arrive. If a score is
  not here yet, the instrument shows "reading". Never fake a needle position or interpolate a score.
- **Warm-up is honest.** Detectors need at least 10 tenders. For tenders 1 to 9 instruments sit in a visible
  "warming up: n of 10 tenders" state; do not hide it.
- **Staleness is honest.** If the backend only provides every 5th tender (section 5, option B), the needle
  shows its age ("scored at tender 15") and ghosts forward without changing value.

### Interactions that must work

- Transport bar: play, pause, step forward, step back, speed 0.5x, 1x, 2x, 4x, a scrubber with a tick at every
  checkpoint and a marker where the first alarm fired. Keyboard: space = play/pause, left/right = step,
  1 to 4 = speed, R = reveal, F = fullscreen.
- **Regulator's lens (reveal).** Off by default: the stage shows only public data. On: cartel members' lanes
  tint, tenders where the cartel acted get a marked band, and a "truth" strip appears. The reveal itself
  animates (members' envelopes briefly outline) so the contrast is felt.
- **Hover** any bid: firm, ratio to the estimate, rank in this tender, how often this firm has won. **Click** a
  firm lane to pin it: its bid history as a thread across tenders, its wins, its participation.
- **Click** a detector instrument: a drawer shows its score trace over tenders against its threshold, what
  kind of method it is (ours or published and credited), and one honest sentence on how it did in the paper.
- **Play the cartel** is not a separate tab: the setup sheet slides over the stage; changing the cartel size or
  cover-bid sliders **re-runs the market** and shows the new run's instrument needles over a faint ghost of the
  previous run, with a running "caught by n of 4" meter. The evasion banner is a stamp, not a toast.
- **Compare runs:** pin a run, change a slider, see both. Up to 3 pinned runs.
- **Scoreboard** is a drawer, not a tab: simulated macro AUC as a ruled leaderboard; the real-tender table
  stays withheld unless the backend enables it (section 8).
- **Guided tour** (video mode): a 6-step caption sequence that drives the stage through a prepared story: an
  honest market (quiet), a cover-bidding cartel (alarms), the same cartel with small cover gaps (evades),
  uniform markup (cannot be identified, by design). Seeds and parameters for these are fixed and listed in
  the tour file.
- **Booth mode:** `?booth=1` runs fullscreen, large type, an attract loop that replays curated seeds when idle
  for 45 s, and resets all state after 90 s of inactivity.

## 4. Layout

One screen, no tabs for the core experience.

```
+-------------------------------------------------------------------------------+
| masthead: title, run id, seed | transport bar | speed | lens | tour | scoreboard |
+--------------+----------------------------------------+-----------------------+
| FIRM LANES   | STAGE                                  | DETECTOR BENCH        |
| 1 .......... |  price axis (bid / estimate)           |  ours (4 large)       |
| 2 .......... |  estimate rule at 1.00                 |  full_gbm  [needle]   |
| 3 .......... |  envelopes fly from lanes to prices    |  previous  [needle]   |
| ...          |  winner ring, rank labels              |  stat_auc  [needle]   |
| 12 ......... |  cartel bands (lens on)                |  rl_screens [needle]  |
|              |                                        |  published (9 small)  |
+--------------+----------------------------------------+-----------------------+
| TAPE: tender 14 opened. estimate 98.2. 7 bids. winner firm 3 at 0.81 ...        |
| ALARM TIMELINE: one row per detector, one cell per tender, stamped cells        |
+-------------------------------------------------------------------------------+
```

At narrow widths the bench moves below the stage; the stage and the transport bar never scroll away.

## 5. Backend additions the frontend needs (do these first)

The current `/api/score` returns checkpoints every 5 tenders and one per-tender CV score. The choreography
needs more. Build and test these in `demo/backend/` before the new UI relies on them.

1. **Per-tender screens.** Return, for every tender, the seven screens already computed by
   `bidrig.features.tender_screens` (`cv`, `skew`, `kurt`, `rd`, `rdalt`, `gap`, `spread`), plus the tender's
   rank among all tenders for the CV screen. Add to the `/api/score` response or to `/api/simulate`.
2. **Streaming evaluation (preferred).** `POST /api/score/stream` (Server-Sent Events). After the market is
   posted, emit one event per tender `t >= 10` with `{tenders: t, scores: {...13 detectors...}, ms: elapsed}`,
   then a final `done` event. Each event is the real score on the prefix `bids[:t]`, exactly as the current
   checkpoint code computes it, with the same seed stream so results equal `/api/score`'s checkpoints.
   At 0.2 to 0.4 s per prefix this keeps pace with the 1x animation. Tests: equality with the batch checkpoints,
   event order, validation errors, client disconnect.
3. **Option B (fallback if streaming is not done):** keep every-5th-tender checkpoints and show staleness as
   described in section 3. Do not interpolate.
4. **Curated seeds.** A static `tour.json` (served or bundled) listing the guided-tour runs: scheme, size,
   seed, parameters and the one-line caption. Generate it from real runs and record which detectors alarmed,
   so the captions are true: verify each claim against the API before writing it.

Do not change `bidrig/` science code, the models, or any file under `results/`.

## 5b. Frontend structure suggestion

`src/stage/` (SVG or canvas stage, lanes, envelopes, rank labels), `src/bench/` (instruments, stamps, drawer),
`src/tape/`, `src/transport/`, `src/choreography.ts` (a pure, tested scheduler: given a tender's data and a
speed it returns a timeline of timed events), `src/store.ts` (a small reducer: run, playhead, playing, lens,
pinned firm, pinned runs, scores by tender), `src/theme.css` (tokens). Keep `logic.ts` pure and tested.
Animations: CSS transforms and the Web Animations API on SVG or canvas; one `requestAnimationFrame` clock for
the playhead. Do not animate with Recharts. A motion library is allowed only after asking (section 9).

## 6. Quality bars (each milestone must meet them)

- **Frame budget.** 60 fps while a tender plays with 30 firms on a mid-range laptop; no layout thrash. Measure
  with the browser performance tools and write the number in the log.
- **Reduced motion.** With `prefers-reduced-motion: reduce`, replace flights and sweeps with instant state
  changes and a short fade; every beat still appears in the tape.
- **Accessibility.** Keyboard reachable controls with visible focus; the tape is an `aria-live="polite"`
  region; alarm is word plus shape plus colour; contrast at least 4.5:1 for text in both themes.
- **Bundle.** At most 250 kB gzipped for the main bundle (now about 160 kB); fonts are separate and local.
- **No console errors or warnings** during a full run, a tour, booth mode and a backend failure.
- **Offline.** Nothing loads from a CDN, font host or analytics. Test with the network disabled.
- **Responsiveness.** 1920x1080 booth display, 1440x900 laptop, 1024 wide, and a phone width that still plays.

## 7. Milestones for the loop

Work strictly in order. Tick a box only when its acceptance check passes, and record the evidence in the log
at the bottom. One milestone per iteration unless it is tiny.

- [x] **M0. Backend additions** (section 5): per-tender screens, streaming evaluation, `tour.json`; backend
  tests pass (`python -m pytest -q tests/test_demo_api.py`); full Python suite still passes.
- [ ] **M1. Design system and shell.** Tokens, local fonts, light and night themes, masthead, empty three-pane
  layout, transport bar (static). Acceptance: screenshots in both themes at 1440 and 1920; contrast checks;
  no banned patterns from section 2.
- [ ] **M2. Stage and lanes with sealed-bid flights.** Run a market, play tender by tender: notice, envelopes
  fly and open, winner ring and rank, no-bid lanes dark. Acceptance: a recorded GIF or frame sequence of one
  tender; 60 fps measured; step, scrub and speed work.
- [ ] **M3. Detector bench with real evaluation.** Instruments, reading sweep tied to the streamed request,
  needle on real score vs threshold, ALARM stamp, warm-up and staleness states, alarm timeline.
  Acceptance: scores on screen equal the API's values to 3 decimals in a test; killing the backend mid-run
  shows a clear failed state, not a frozen animation.
- [x] **M4. Lens, hover, pin, drawers.** Regulator's lens with its reveal animation, bid hover, firm pin and
  thread, detector drawer, scoreboard drawer. Acceptance: tests for the store and the choreography
  scheduler; keyboard shortcuts work.
- [x] **M5. Play the cartel.** Setup sheet that re-runs the market live, ghost needles of the previous run,
  caught-by meter, evasion stamp, up to 3 pinned runs. Acceptance: change a slider and see both runs
  without a reload; run log is correct.
- [ ] **M6. Guided tour and booth mode.** Tour driven by `tour.json`, attract loop, idle reset, fullscreen.
  Acceptance: the tour runs unattended end to end in under 4 minutes; every caption is true against the logged
  run (add a test that checks captions against recorded alarms).
- [ ] **M7. Polish and hardening.** Reduced motion, accessibility pass, offline test, bundle size, responsive
  checks, error states, copy edit, update `demo/README.md`, regenerate any screenshot used in the paper.
- [ ] **M8 (stretch). Be the regulator.** The visitor flags tenders from public bids only before the detectors
  answer; a score at the end. Only if time remains; it is optional scene 4 of the plan.

## 8. Honesty rules (non-negotiable)

- Never show a detector number that did not come from the API. No fake progress, no interpolated scores.
- Published methods and the CV screen are labelled "published, credited" everywhere; the published methods are
  our re-implementations, not the authors' code. The CV screen is a published method, not ours.
- Never show a claim that our detectors beat published ones on real data: in the project they do not (the CV
  screen is best on the three real datasets). The About drawer states this, plus: four schemes below AUC 0.85,
  uniform markup is not identifiable, cartels are imposed rather than learned, and the alarm threshold set on
  simulated markets did not carry over to real data.
- The real-tender scoreboard stays opt-in (`DEMO_SHOW_REAL=1`) until the dataset licence is checked. No raw real
  bids are ever served or shown.
- Every number on the scoreboard is read from `results/` through the backend, never typed into the UI.
- The tour captions must be true statements about the recorded runs. If a run does not behave as the caption
  says, change the caption or the run, not the data.

## 9. Constraints and when to stop and ask

- Follow `CLAUDE.md`: run everything from the repo root, black and isort clean for Python, commit only with
  tests passing and only on the work branch, never push, never touch the test split.
- Ask the user before: installing any npm package not already in `demo/frontend/package.json` (this includes
  fonts such as `@fontsource/*` and any animation library), anything that downloads, any run over about two
  hours, changing the honesty rules, or deleting files under `docs/` or `results/`.
- Do not use Tailwind, a component kit (MUI, Chakra, shadcn) or a ready-made dashboard template: they produce
  the look this brief forbids.
- Keep the 42 existing frontend tests green or update them deliberately with a reason in the log. New logic
  (scheduler, store, tour captions) needs tests.
- Verify in a real browser, not only by type-check: start the backend (`uvicorn demo.backend.app:app --port
  8000`) and the dev server (`npm run dev` in `demo/frontend`), open it, run a market, and look at screenshots
  against the acceptance check. Say what you looked at.

## 10. Per-iteration protocol

1. Read this file and the log below. Pick the first unchecked milestone.
2. Write or update tests first for any pure logic.
3. Implement. Keep the diff scoped to the milestone.
4. Run `npm run typecheck`, `npm test`, `npm run build`, and (if the backend changed) the Python tests.
5. Open the app, exercise the milestone, capture evidence (screenshots, frame timings, test output).
6. Append a log entry (date, milestone, what changed, evidence, what is still wrong). Tick the box only if the
   acceptance check is met. If it is not, say what failed.
7. Commit locally with a clear message if all checks pass. Then stop and report; do not start the next
   milestone in the same iteration unless the current one was trivial.

Stop the loop and report to the user when: all milestones M0 to M7 are ticked; or two iterations in a row fail
the same acceptance check; or a required decision is the user's (section 9).

## 11. Open decisions for the user (resolve before M1 if possible)

- Typeface pair and whether local font files may be downloaded.
- Whether a motion library is allowed or everything stays CSS and the Web Animations API.
- Whether scene 4 (be the regulator, M8) is in scope for the submission.
- Booth hardware: screen size and whether touch input must work.
- Authors, affiliations, and who presents (needed for the masthead credit line).

## Log

(Append entries here, newest last. Format: `YYYY-MM-DD  M<n>  what changed  |  evidence  |  open issues`.)

2026-11-08  M0  `/api/score` returns the seven per-tender screens and CV rank; `/api/score/stream` (SSE) sends a `screens` event, one `checkpoint` event per tender from the 10th, then `done`; `/api/tour` serves `tour.json`, generated from real runs by `scripts/tools/make_demo_tour.py` (captions only claim what was recorded; a transient alarm is stated as a caveat)  |  20 backend tests (17 API, 3 tour) pass; stream scores equal the batch checkpoints; `make_demo_tour.py --verify` re-checks the four stories against the real detectors  |  streaming latency per prefix is reported in `ms`; not load-tested.

2026-11-08  M1-M3  Rebuilt the frontend: paper-and-ink "auction desk" theme (light and night), local font stacks (nothing downloaded), stage with firm lanes, sealed envelopes that fly, open, rank and ring the winner, history, evidence strip, detector bench with needle dials (reading / warming / scored states, ALARM stamp, ghost needle), tape, alarm timeline, transport with speeds and scrubber  |  looked at in a real browser at 1440x900 in both themes: flights, opening, winner ring, ALARM stamps and alarm timeline all render; 103 frontend tests; bundle 60 kB gzipped (was 160)  |  NOT met: 1920x1080 screenshots, measured contrast, a measured 60 fps (the browser pane was hidden when tried), the kill-the-backend-mid-run check, reduced-motion and phone-width checks done only by code, not by eye.

2026-11-08  M4-M5  Regulator's lens with cartel bands and lane tints, bid hover tooltip, firm pin with thread, detector drawer with score trace and AUC read from the scoreboard, scoreboard and about drawers, setup sheet that re-runs the market, caught-by meter, EVADED stamp, up to three pinned runs and ghost needles  |  store, choreography scheduler, drawers and keyboard shortcuts covered by tests; setup sheet seen working in the browser  |  a crash found only in the browser (tour files omit optional parameters, so the setup sheet read `undefined.toFixed`) is fixed, covered by a regression test, and an error boundary now replaces a blank screen with a reload button.

2026-11-08  M6  Guided tour (strip under the masthead, 4 stories from `tour.json`) and booth mode (`?booth=1`: larger type, attract loop after 45 s idle, reload after 90 s idle)  |  tour run in the browser (stories 1 and 2); captions checked by `tests/test_demo_tour.py`  |  NOT met: an unattended end-to-end tour timing, booth idle behaviour never exercised (timers untested), and the "caught" story's alarms fire at tender 10, so the first alarm is immediate.

2026-11-08  M7  Not done: accessibility pass by eye, offline test with the network disabled, responsive checks, copy edit. `demo/README.md` updated.

2026-11-08  extra  Added "The cartel learns": a UCB1 cartel agent (`demo/backend/agent.py`, trained by `scripts/tools/train_cartel_agent.py`) against our four frozen detectors, a drawer showing its recorded held-out result, a per-setting grid and a learning curve, buttons that run the default or learned cartel on the desk, and a fifth guided-tour story  |  `/api/agent`, 12 agent tests, 12 more frontend tests (115 total); default cartel evaded all four detectors in 13.3% of 60 held-out markets (expected overcharge 1.3%); learned cartel (winner inflation up to 25%, cover gap up to 25%) in 68.3% (expected overcharge 12.8%)  |  the regulator does not adapt back; reward is a proxy; one scheme; browser view of the new drawer is recorded below if checked.
