# aamas_upgrade: the demo, upgraded for AAMAS

A separate folder for the upgrades discussed after the first demo (`demo/`), so the working demo stays as it
is. It reuses the demo's backend and detectors (`demo/backend/`, `bidrig/`) and has its own frontend copy.

Run (from the repo root, backend first):

```bash
python aamas_upgrade/run_arms_race.py            # about 15-20 minutes; writes results/arms_race.json
uvicorn aamas_upgrade.backend.app:app --port 8000
cd aamas_upgrade/frontend && npm run dev         # http://localhost:5173 (node_modules is a junction to demo/frontend)
cd aamas_upgrade/frontend && npm run build       # then the backend serves it at http://localhost:8000/
```

Tests: `python -m pytest -q aamas_upgrade/tests` (also part of the normal `pytest`), `cd aamas_upgrade/frontend && npm test`.

## The seven upgrades: status

| # | Upgrade | Status |
|---|---|---|
| 1 | A regulator that adapts back (arms race) | built and run once: `arms_race.py`, `real.py`, `run_arms_race.py`, `/api/armsrace`, "The arms race" drawer; result in the log below and IMP-10 |
| 2 | The visitor plays an agent (be the cartel, be the regulator) | both built: "Beat the agent" (be the cartel) and "Be the regulator" (`regulate.py`, `/api/regulate`, `Regulate.tsx`) |
| 3 | Evidence a reviewer can trust (more markets, seeds, intervals, honest false alarms) | mostly done: held-out fresh markets, Wilson intervals, honest-market rates every round, 5 seeds on the 5x5 grid and 3 on an 8x8 grid (IMP-11, claim 27); not yet: varying the regulator's own fitting, a usability check |
| 4 | Multi-agent depth inside the cartel (each firm an agent that can defect) | built and run once: `defect.py`, `run_defection.py`, `/api/defection`, "Cartel members decide" drawer; result in IMP-13 and claim 29 |
| 5 | The buyer's side (choose the auction rule or alarm threshold) | built: `buyer.py`, `/api/buyer`, `Buyer.tsx` (the buyer chooses an auction rule; the alarm threshold is the regulator's choice in item 2); result in IMP-12 and claim 28 |
| 6 | Explanations (why a detector alarmed) | built: `explain.py`, `/api/explain`, a "Why this score?" panel in each of our four detectors' drawers; occlusion against honest-market medians, not a causal claim |
| 7 | Paper, presentation, licence and reproducibility | groundwork done in `aamas_upgrade/paper/` and `REPRODUCE.md`: seven references record-checked, licence findings, outline and video script; **not done**: the paper, the video, the code licence, the dataset-licence answer from the data authors, and every decision listed at the end of `paper/demo_paper_outline.md` |

## Item 1: how the arms race works

Each round the cartel agent (UCB1 over 25 cover-bidding settings, `demo/backend/agent.py`) learns against the
regulator as it stands. The regulator then sees every market the cartel played that round as collusion examples,
refits our four detectors and sets their alarm thresholds again for 5 % false alarms on the same honest
calibration markets. Held-out checks use markets never used for training: the cartel's chosen setting, the default
cartel and honest markets, before and after each update. Seed ranges are disjoint and a test enforces it.

Guards against fooling ourselves: thresholds are always re-set on honest markets; every round reports the
share of honest markets with no alarm; rates carry Wilson intervals; the loop refuses configurations whose
training seeds would reach the held-out range.

## Log

(Newest last. Format: `date  item  what  |  evidence  |  open issues`.)

2026-11-08  setup  Created this folder, `arms_race.py`, `real.py`, `run_arms_race.py`, the upgrade backend (`/api/armsrace`, `DEMO_DIST` override in `demo/backend/app.py`) and a frontend copy with an arms-race drawer  |  8 backend tests (toy regulator, seed disjointness, refusal of unsafe configs, consistency of the recorded result), 129 frontend tests, tsc clean  |  the real run is in progress.

2026-11-08  item 1 and part of 2  Ran the arms race (6 rounds x 250 tries, 806 s) and built "Beat the agent" (`/api/challenge`, a drawer, 6 fixed fresh markets, score = overcharge x share evaded, compared with the default cartel and the learned agent)  |  the cartel's chosen setting was the same every round (winner inflation up to 25%, cover gap up to 25%, the edge of the grid). Its evasion of fresh markets fell from 65% against the original regulator to 47% after one retraining, then stayed between 38% and 43% for the next 5 rounds; the default cartel was evading 3% by the end. Honest markets with no alarm fell from 80% to 57%; recorded as IMP-10 in `docs/experiment_log.md` and claim 26; 14 backend tests and 137 frontend tests pass  |  differences between rounds 2 to 6 are within noise; the cartel's best setting never moved and sits on the grid edge; one run; no repeat seeds; the scenes had not yet been viewed in the browser when this entry was written.

2026-11-08  item 3  Repeated the arms race: 4 more seeds on the 5x5 grid and 3 seeds on an 8x8 grid reaching 40% (`run_repeats.sh`, `aggregate_repeats.py`, `grid` and `seed_shift` options, 7 runs, about 2.5 hours)  |  5x5: evasion 67% against the original regulator, 51% after one retraining, 43% after the last (range 35 to 53%); best setting on the grid edge in 5 of 5 runs. 8x8: 78%, 38%, 24% (17 to 32%); best setting inside the grid in 3 of 3. Honest no-alarm fell from about 85% to 68% in both  |  the 8x8 runs are only 3; why the wider grid ends lower is not tested; the regulator's own fitting is not varied; the drawer still shows the first run only.

2026-11-08  item 6  Built explanations: for one market and one of our four detectors, each feature group and each single feature is replaced by its honest-calibration median and the score drop is shown (`aamas_upgrade/explain.py`, `POST /api/explain`, `Explain.tsx` in the detector drawer, fetched on click)  |  7 backend tests (a driving feature gets the largest drop, every column in exactly one group, the explained score equals `/api/score`), 6 frontend tests (143 in all); checked in the browser on a cover-bidding market: for full_gbm the dependence group carried most of the score, for another detector the literature screens did  |  occlusion with correlated features can split or hide credit; honest medians come from simulated markets only; published methods (the `pub:` detectors) have no panel; not tested with users.

2026-11-08  item 2b  Built "Be the regulator": the visitor picks each detector's false-alarm level (1 to 20%) and how many of the four must agree, then acts on 60 fixed markets (20 honest, 20 default cartel, 20 learned cartel); the page shows what was acted on per kind, a net score (cartel markets acted on minus honest markets acted on, equal weights, a stated choice), the project setting beside it, and all 20 possible settings as dots  |  8 backend tests, 6 frontend tests (149 in all); checked in the browser against the real detectors (first request about 30 s, then cached). Project setting (5%, any one): honest markets acted on 15%, default cartel 95%, learned cartel 25%; the best of the 20 settings on this sample (20%, any one) catches 70% of the learned cartel and acts on 40% of honest markets  |  20 markets per kind (steps of 5 points); the markets were not used to set the detectors but the visitor can pick the best setting on them, so a best-looking setting is optimistic; the four detectors together act on about 15% of honest markets at the project setting, more than 5%; the net score weighting is arbitrary; not tested with users.

2026-11-08  item 5  Built the buyer's side: for each auction rule (first price, Italian-style average bid, Japanese-style price floor) 20 honest, 20 default-cartel and 20 learned-cartel markets are played; the page shows the price paid as a share of the estimate, the learned cartel's extra price with a bootstrap interval, and our four detectors' alarm rates  |  8 backend tests, 9 frontend tests (158 in all); `service.SimRequest` got an optional `rule` (default unchanged, tested); real run recorded in `aamas_upgrade/results/buyer_rules.json` (about 60 s per rule)  |  see IMP-12: the rule changes the honest price more than the cartel does; the detectors falsely alarm on 50% of honest price-floor markets; one cartel size, 20 markets per kind, intervals wide.

2026-11-08  item 4  Built cartel members as independent Q-learning agents who choose to comply or defect each tender, with a price war of 0, 3 or 10 tenders after any defection; ran 2 cartel sizes (4 of 12, and all 12) x 3 enforcement lengths x 3 learning seeds, each trained on 500 markets and tested on 60 fresh markets against our four detectors (about 11.5 minutes)  |  12 backend tests, 3 consistency tests on the recorded study, 6 frontend tests (164 in all). Learners defected in every setting (about 50 to 98% of decisions), prices came out near the honest price, and member payoffs near the honest payoff, not the imposed cartel's; numbers in IMP-13  |  the result depends on our payoff and enforcement assumptions and on small tabular learners; one learning rate, one discount, no equilibrium analysis; learning runs differ a lot (defection 42 to 54% over three seeds with no enforcement); not tested with other payoff splits.

2026-11-09  item 7  Groundwork only: `paper/related_work_checked.md` (seven references, bibliographic records confirmed from index pages; full texts not read; the CV screen's source still undecided between Abrantes-Metz et al. 2006 and Imhof et al. 2018), `paper/licence_and_data.md` (the article is reported CC BY-NC-ND 4.0 by repositories; the supplementary data's own licence is not verified; the code has no licence file), `paper/demo_paper_outline.md` (page plan, candidate claims, five-minute video script, decisions for the authors), `REPRODUCE.md`, `run_buyer.py`  |  no code changed besides `run_buyer.py`; AAMAS 2027 dates confirmed from the call page (27 Dec 2026), its page limit and video rules were not  |  no claim chosen, no paper text, no video recorded, `run_buyer.py` not yet run, nothing emailed.

2026-11-09  item 7  The user chose the paper claims: all four groups (detectors beat published ones on simulated markets; real tenders: CV screen as good or better; learning cartel and arms race; buyer's rule and defecting members), each with its caveat. Recorded in `paper/demo_paper_outline.md`  |  no code changed  |  remaining decisions: authors, travel and student status, real-tab licence and email, code licence, CV-screen source, double-blind or not.

2026-11-09  item 7  Drafted the paper text: `paper/main.tex` (generic article class, to be moved into the AAMAS template) and `paper/refs.bib` (seven record-checked references)  |  every number was copied from the claims table or experiment log; placeholders for authors, video and code URLs, the CV-screen source and set-up requirements  |  not compiled (no TeX engine here); length against the page limit unknown (about 1,900 words, probably over four pages); no figures or screenshots yet; related-work descriptions are from abstracts only; the paper has not been read by anyone but the drafter.

2026-11-09  item 7  Trimmed the paper draft from about 1,900 to about 1,290 words (`paper/main.tex`, now two-column 9 pt; `paper/wordcount.py` gives the count). Kept all four claim groups with their numbers and caveats; compressed the scene list into one paragraph and the claims into shorter paragraphs  |  about 1.3 pages by an assumed 1,000 words per page for a two-column ACM-like layout (my assumption, not measured)  |  still not compiled; the real length needs the AAMAS template and a TeX engine; no figures or screenshots yet, which will take space; the 2027 page limit is unconfirmed.
