# Experiment log

Each entry: date, hypothesis, change, command, outcome, failures. Locked-test runs are marked
**LOCKED** and also recorded in `results/locked_runs.jsonl`.

## 2026-10-21 E0: setup and pre-registered protocol

Lessons carried over from the old repo (`docs/experiment_log.md` there):
- A price-level screen flagged honest markups as collusion. Here every identity feature uses
  residuals relative to the tender median, which removes uniform markups and the estimate.
- Calibration that did not match the simulator's start state gave a 70 % false-alarm rate.
  Here thresholds are set on the `calib` split, drawn from the same generator as `tuning`.
- An AUC rank bug once printed all zeros. Here every metric has separated, reversed and tied
  tests (`tests/test_metrics.py`).
- Background scripts with syntax errors were launched unchecked. Scripts are syntax-checked
  with `py_compile` and logs are checked after launch.

Protocol fixed before any validation numbers were seen:
- Splits: `tuning` (400 honest + 50 per mechanism), `calib` (300 honest, same spec), and
  `validation` (honest and each mechanism at in-distribution, sizes {8, 9, 23, 24} and
  spreads [0.04, 0.06] ∪ [0.18, 0.22]; 100 honest / 25 collusive per set). `test`, which is
  locked, has in-distribution sets, unseen sizes {6, 7, 25..30}, unseen spreads
  [0.02, 0.04] ∪ [0.22, 0.30], three honest stress sets (markup 20-25 %, capacity 0.15-0.30,
  noisy estimates and costs) and the uniform-markup control. It has 100 honest / 40 collusive
  per set. Tuning range: 10-22 firms, spread 0.06-0.18, 20-60 tenders.
- Seeds 0-9. CIs use a two-level bootstrap (seeds, then markets within sets), paired across
  designs.
- C1: for each held-out mechanism, LOMO AUC ≥ 0.85, both pooled against all honest test sets
  and per condition (in / size / spread) against honest markets of the same condition.
- C2: the alarm rate at the threshold set for 5 % false alarms on `calib`, using the model
  trained on all mechanisms, is ≤ 0.10 on every honest test set.
- C3: the paired difference in macro LOMO AUC against every baseline (lit GBM and seven
  single screens) has its 95 % CI lower bound above 0.
- C4: for every mechanism, the lower CI bound of precision@10 % (held-out mechanism plus all
  honest markets) is above the base rate (1/6 on test).

Checks: 35 tests pass; `check_determinism.py` gives identical hashes for 1 vs 4 workers and
across processes, and different hashes for seed+1.

Smoke run (not evidence; 2 seeds, scale 0.15, 30 bootstraps):
`run_validation.py --tag smoke --designs full_gbm,dep_gbm --seeds 0-1 --scale 0.15`.
Macro LOMO AUC: full_gbm 0.748, dep_gbm 0.693, lit_gbm 0.739. Dependence features alone are
weaker than the literature GBM at this scale.

## 2026-10-21 V1: first validation run (feature v1, tender null only)

- Command: `run_validation.py --tag v1 --designs full_gbm,knowledge_gbm,dep_gbm,change_gbm,seq_gbm,full_minus_dep,full_minus_change,full_minus_seq` (seeds 0-9, 300 bootstraps). Output `results/validation_v1.{json,md}`.
- Macro LOMO AUC [95 % CI]: full_gbm 0.847 [0.840, 0.855]; lit_gbm 0.806 [0.795, 0.816]; dep_gbm 0.771; knowledge_gbm 0.770; change_gbm 0.494; seq_gbm 0.549; best single screen (rdalt) 0.692.
- full_gbm per mechanism (pooled): rotation 0.946, price_fixing 0.945, cover 0.932, complementary 0.930, intermittent 0.833, noisy_defecting 0.784, bid_suppression 0.742, partial_fringe 0.661.
- FA at the calib 5 % threshold (all-mechanism model): in 0.053, size 0.096, spread 0.061.
- Validation criteria for full_gbm: C1 fail (4 mechanisms < 0.85), C2 pass, C3 pass, C4 pass.
- Diagnosis (univariate AUCs, tuning seed 0): many dependence z-scores are below 0.5 because the tender null also destroys honest persistent-efficiency structure, so honest markets get large z-scores too. The change and seq groups carry almost no signal alone.
- Process note: the bootstrap took about 50 minutes because macro and difference statistics recomputed every AUC; a per-resample memo was added to `evaluate` (no change to values).

## 2026-10-21 I1 (workstream: dependence features): time null added to the tender null (feature v2)

- Hypothesis: standardising identity statistics against a null that shuffles each firm's residuals across its tenders keeps honest persistent-efficiency structure in the null, so collusive coordination stands out more. Falsifier: macro LOMO AUC of dep_gbm not above v1's CI.
- Change: `permute_within_firms`; every identity statistic is reported against both nulls (`dep_<k>` tender, `dep_<k>_t` time; firm dispersion raw under the time null); new `close_pair` statistic (top-3 pair share of co-bids within 3 %). The time null alone (first try, tuning seed 0 univariate) removed the win/loss signal (cover 0.82 → 0.52), hence both nulls.
- Command: `build_features.py --seeds 0-9`, then `run_validation.py --tag v2 ...` (same designs).
- Outcome: dep_gbm 0.771 → 0.826 [0.814, 0.836]; full_gbm 0.847 → 0.862 [0.853, 0.871]; knowledge_gbm 0.770 → 0.822. full_gbm per mechanism: price_fixing 0.972, complementary 0.957, rotation 0.951, cover 0.945, intermittent 0.856, noisy_defecting 0.794, bid_suppression 0.751, partial_fringe 0.668. FA in/size/spread 0.051/0.073/0.053. Validation criteria: C1 fail, C2-C4 pass. KEPT.
- Ablation: full_minus_change 0.864, full_minus_seq 0.862, full_minus_dep 0.801. The change and seq groups add nothing measurable; dep adds about 0.06.

## 2026-10-21 I2 (workstream: detector): participation features + knowledge tail score fused with the GBM (feature v3)

- Hypothesis: under LOMO a held-out mechanism's unique signal (e.g. bid suppression's missing bids) cannot be learned from the other mechanisms. A tail score with label-free, knowledge-fixed directions (`TAIL_DIRECTIONS`), fused with the GBM through honest p-values (`Fused`, score = -log min(p_gbm, p_tail)), should raise the worst mechanisms. Falsifier: no gain in min-mechanism or macro LOMO AUC beyond the CI.
- Change: `part` group (`part_rate`, `part_low`, `part_group` greedy mutual-exclusion group); `TailScore`, `Fused`; designs full_part_gbm, lit_dep_part_gbm, tail_only, full_fused, lit_dep_part_fused.
- Command: `build_features.py --seeds 0-9` then `run_validation.py --tag v3 --designs full_gbm,full_part_gbm,lit_dep_part_gbm,tail_only,full_fused,lit_dep_part_fused`.
- Outcome (macro LOMO AUC / min mechanism): full_gbm 0.862 / 0.668; full_part_gbm 0.863 / 0.677; lit_dep_part_gbm 0.866 [0.859, 0.874] / 0.682; tail_only 0.774 / 0.600; full_fused 0.864 / 0.687; lit_dep_part_fused 0.866 / 0.688. full_fused raised bid_suppression 0.751 → 0.811 but lowered noisy_defecting 0.794 → 0.767 and intermittent 0.856 → 0.836. All CIs overlap full_gbm's. FA ≤ 0.065 everywhere.
- Decision: NO validation gain. The code stays (superset features, extra designs) but the reference design remains full_gbm. No-gain count for the detector workstream: 1.

## 2026-10-21 I3 (detector): pair-maximum statistics for small cartels (prototype, falsified before implementation)

- Hypothesis: a top-3 mean dilutes a 2-3 firm cartel's single pair; the maximum pair statistic (time null) should separate partial_fringe better.
- Command: scratch prototype on 120 fresh tuning-spec markets per mechanism (seed 77, split label "proto", not a benchmark split).
- Outcome: univariate AUC vs honest: pair-correlation max 0.732 (partial_fringe), 0.448 (noisy), 0.457 (suppression); "both above median and within 10 %" pair max 0.613 / 0.405 / 0.398. Top-3 pair correlation already gives about 0.75 on partial_fringe (v2 diagnostic). No gain, not implemented. No-gain count: 2.

## 2026-10-21 I4 (detector): monotone GBM constraints along the knowledge directions

- Hypothesis: constraining the GBM to be monotone in `TAIL_DIRECTIONS` stops it fitting mechanism-specific non-monotone patterns, so held-out mechanisms transfer better. Falsifier: no gain beyond the CI.
- Command: `run_validation.py --tag v3mono --designs full_gbm,lit_dep_part_gbm,full_part_mono,lit_dep_part_mono`.
- Outcome (macro / min mechanism): full_gbm 0.862 / 0.668; lit_dep_part_gbm 0.866 / 0.682; full_part_mono 0.865 / 0.674; lit_dep_part_mono 0.867 [0.859, 0.874] / 0.678. Per mechanism (lit_dep_part_mono): noisy_defecting 0.806, bid_suppression 0.760, partial_fringe 0.674. No significant gain.
- No-gain count for the detector workstream: 3 (I2, I3, I4). STOP RULE reached for this workstream.

## 2026-10-21 Design freeze

- On validation, C1 is unmet for partial_fringe (0.67-0.69 across designs), bid_suppression (0.75-0.81) and noisy_defecting (0.77-0.81). C2, C3 and C4 pass on validation for full_gbm.
- Freeze rule (keep a change only if validation improves): I1 is the only kept change. The frozen design is **full_gbm** (groups lit, dep, change, seq; GBM_PARAMS as committed; feature v3, whose groups are identical to v2's for these columns). Only this design gets a locked run; the others are not run on test, so test results cannot be used to choose among them.

## 2026-10-21 LOCKED run 1: full_gbm (hash 6cc622540eac3929)

- Command: `build_features.py --seeds 0-9 --splits test`, then `run_locked_test.py --design full_gbm --note "frozen after validation v1-v3mono; only kept change I1 (time null)"` (seeds 0-9, 1000 bootstraps, 551 s). Files: `results/locked_1_full_gbm.{json,md}`, `results/locked_runs.jsonl`.
- Macro LOMO AUC 0.870 [0.862, 0.878]; lit_gbm 0.803 [0.792, 0.812]; difference +0.067 [0.060, 0.074]. Against the single screens: +0.196 (rdalt) to +0.382 (gap), all CIs above 0.
- Per held-out mechanism, pooled AUC (worst of in / size / spread): rotation 0.961 (0.939), price_fixing 0.971 (0.963), complementary 0.971 (0.947), cover_bidding 0.946 (0.921), intermittent 0.871 (0.849, spread), noisy_defecting 0.823 (0.775), bid_suppression 0.744 (0.677), partial_fringe 0.672 (0.621).
- FA, all-mechanism model, calib 5 % threshold: in 0.053, size 0.075, spread 0.072, markup_high 0.043, capacity 0.048, noisy 0.013. Worst LOMO-model FA: 0.116 (size).
- Precision@10 % (base rate 0.167): 0.378 [0.335, 0.418] (partial_fringe) to 0.983 (price_fixing); macro 0.766.
- Uniform-markup control: AUC 0.478 [0.450, 0.503], alarm 0.047. Undetectable by design, as expected.
- Criteria: C1 FAIL (4 of 8 mechanisms below 0.85 in at least one condition; intermittent misses by 0.001 at spread), C2 PASS, C3 PASS, C4 PASS.
- No further locked runs. Another design would need a new freeze based on validation only.

## 2026-10-21 Workstream W2: within-market change detection (targets C1 for intermittent: 0.849 at unseen spreads on the locked test)

Prototypes use 150 fresh markets per mechanism (seed 78, split label "proto"; half in-distribution, half with cost spread 0.18-0.22). Univariate AUC vs honest; the reference is the existing `chg_res_sd` bridge scan.

- W2-1. Hypothesis: a bridge scan on the per-tender closeness of the market's top-5 close pairs jumps inside the cartel window. Result: intermittent 0.731 vs reference 0.794. Falsified; not implemented. No-gain count 1.
- W2-2. Hypothesis: the top-3 close-pair share recomputed in contiguous segments (halves, thirds, middle half), minus its full-history value, concentrates an intermittent cartel. Result: 0.682 vs 0.794. Falsified; not implemented. No-gain count 2.
- W2-3. Hypothesis: an intermittent cartel is an epidemic change (start and stop), so the epidemic scan max |Σz|/√(L(1−L/n)) beats the single-change bridge scan. Prototype: res_sd 0.818 vs 0.794; close 0.552 vs 0.555; gap 0.563 vs 0.581. Implemented as `chg_epi_*` (feature v4, test against brute force) and sent to full validation (`--tag v4`).
- W2-3 validation (`run_validation.py --tag v4 --designs full_gbm,change_gbm,seq_gbm,knowledge_gbm,full_minus_change`, feature v4): full_gbm macro 0.861 [0.852, 0.870] (v3: 0.862); intermittent 0.856 (v3: 0.856); change_gbm 0.500 (v3: 0.494); full_minus_change 0.864. No gain. REVERTED (`bidrig/features.py`, `bidrig/datasets.py` and the test restored to feature v3; `results/validation_v4.*` kept). No-gain count 3. STOP RULE reached for W2.

## 2026-10-21 Final status

- Both workstreams that target the unmet criterion C1 (detector features and within-market change detection) ended by the three-iterations-without-gain rule. Making the simulator's mechanisms easier to detect would change the benchmark to fit the detector, so it was not done. Real data needs a labelled per-bid dataset from the user (rule 5).
- Locked result stands as run 1 (full_gbm): C1 not met (documented as a limitation), C2-C4 met. The source after the revert matches the locked design's source.

## 2026-10-22 D1: real data source (user approved the download)

- Source: supplementary file of García Rodríguez, Rodríguez-Montequín, Ballesteros-Pérez, Love, Signor (2022), "Collusion detection in public procurement auctions with machine learning algorithms", Automation in Construction 133, 104047. URL `https://ars.els-cdn.com/content/image/1-s2.0-S0926580521004982-mmc2.zip`, 1,530,786 bytes, sha256 bcf4bc280227326bfa3e761c4163173fd29c5452c37d65d08269a00a5fa209f0.
- Stored outside the repo at `C:/Users/Lohit Vijayabaskar/real_data/rodriguez2022/` (`raw/` zip; `data/` extracted CSVs and README). The bundled `Collusion_Detection_Code.py` was not extracted or run. The data is not committed (licence not checked).
- Inspection (`python -I`, read-only):

| dataset | bids | tenders | median bids/tender | firm IDs | pre-tender estimate | per-bid member label (original) | tenders mixing members and non-members |
|---|---|---|---|---|---|---|---|
| Japan (Okinawa) | 13,515 | 1,080 | 12 | yes, 1,665 firms (median 6 tenders per firm) | yes | 8 % of bids | 216 |
| Italy (Turin) | 20,286 | 278 | 70 | yes, 821 firms (median 11) | yes | 40 % | 275 |
| Brazil (Petrobras) | 683 | 101 | 5 | yes, 272 firms (median 1) | yes | 19 % | 6 |
| USA | 7,004 | 3,754 | 2 | yes, 120 firms (median 9) | no | 12 % | 252 |
| Switzerland GR / See-Gaster | 21,231 | 4,344 | 4 | no | no | 59 % | 1,717 |
| Switzerland Ticino | 1,629 | 224 | 7 | no (consortium only) | no | tender label only | 0 |

- `Collusive_competitor` (the paper's thresholded label) is constant within every tender, so it is a tender label. `Collusive_competitor_original` is per bid (cartel membership).
- Fit to this project: Japan, Italy and Brazil have everything the detector uses (bids, persistent firm IDs, an estimate). The USA lacks an estimate, and the Swiss sets lack firm IDs (literature screens only).
- Gaps: no cartel identifier within a dataset. Italy's `Cartel_name` is 0/1, which looks like a membership flag, not a cartel identity; this is unverified. Leave-one-cartel-out therefore becomes leave-one-dataset-out. The data has no natural "market" unit of repeated tenders, so one has to be defined (e.g. windows of consecutive tenders), and that choice changes what the market-level score means. Date values in Brazil include a sentinel (-922337203).

## 2026-10-22 D2: real-data loader and the window rule (descriptive only; no detector run)

- Change: `bidrig/realdata.py` (`load`, `standardise`, `make_windows`) and `tests/test_realdata.py` (4 tests; the real-file test skips when the data is absent).
- Facts found while building it:
  - Italy is an average-bid auction: the winner is never the lowest bid (0 of 276 tenders), and `Bid_value` = 100 × PTE × (1 − rebate/100) (ratio median 1.0000). The first-price, winner-based features (cover tracking, win/loss, repeat wins, gap screens) are misspecified for Italy.
  - Japan: the lowest bid wins in 84 % of tenders (consistent with a price floor); tender id order equals date order.
  - Brazil: the lowest bid always wins; id order and date order disagree (Spearman −0.245), and 2 dates are invalid.
- Requested rule, consecutive non-overlapping windows (descriptive counts):

| dataset | W | windows | collusive share ≥ 0.5 | ≤ 0.1 | between | median firms per window | median firms with ≥ 6 bids in window |
|---|---|---|---|---|---|---|---|
| Japan | 20 / 30 / 40 | 54 / 36 / 27 | 0 / 0 / 0 | 32 / 21 / 16 | 22 / 15 / 11 | 204 / 290 / 368 | 0 / 0 / 0 |
| Italy | 20 / 30 / 40 | 13 / 9 / 6 | 7 / 5 / 3 | 1 / 1 / 0 | 5 / 3 / 3 | 244 / 268 / 315 | 102 / 125 / 167 |
| Brazil | 20 / 30 / 40 | 5 / 3 / 2 | 1 / 1 / 0 | 2 / 1 / 1 | 2 / 1 / 1 | 81 / 112 / 144 | 2 / 6 / 10 |

- Consequence: Japan has no collusive window at any size and no firm bids ≥ 6 times in a window, so the identity features are undefined and Japan's held-out AUC cannot be computed. Brazil gives 3-5 windows. A market-level leave-one-dataset-out evaluation is not feasible with consecutive windows.
- Alternative checked: label-free average-linkage clustering of tenders on bidder-set Jaccard distance. Japan: 2 clusters of ≥ 20 tenders (48 tenders, both non-collusive); Brazil: none; Italy (cut 0.6): 7 clusters, 176 tenders, collusive shares 0.59, 1.0, 1.0, 0.4, 0.08, 0.0, 0.0. Only Italy has real repeated markets.
- Status: waiting for the user's choice of real-data unit before any evaluation runs.

## 2026-10-22 D3: tender-level LODO design proposed (user chose option 2); not run

- Change: `bidrig/realeval.py` (screen and leave-tender-out pair features, percentile scaling, LODO, block bootstrap), `tests/test_realeval.py` (6 tests: brute-force check of the leave-tender-out statistics, label independence, scaling, bootstrap, end-to-end smoke on synthetic data), `scripts/run_real_lodo.py` (single run, refuses repeats by hash).
- Design: `docs/real_data_design.md`, hash 1cec4feb56110f6c. Waiting for the user's approval before the one run.

## 2026-10-22 REAL run 1: tender-level LODO (hash 1cec4feb56110f6c, approved by the user, run once)

- Command: `run_real_lodo.py --note "approved by user 2026-10-22 as proposed (hash 1cec4feb56110f6c)"` (33 s; 1000 block-bootstrap resamples). Files: `results/real_lodo_1.{json,md}`, `results/real_runs.jsonl`.
- Pre-registered main question: does real_full_gbm beat real_lit_gbm on each held-out dataset (paired AUC CI above 0)?

| held out | full AUC | lit AUC | full − lit | full FA | full prec@10 % (base) | best single screen |
|---|---|---|---|---|---|---|
| Italy (278, 143 collusive) | 0.779 [0.668, 0.876] | 0.635 [0.492, 0.770] | **+0.144 [0.078, 0.234]** | 0.007 | 0.929 [0.749, 1.000] (0.514) | spread 0.676 |
| Japan (1080, 123) | 0.691 [0.627, 0.758] | 0.674 [0.606, 0.737] | +0.018 [−0.032, 0.069] | **0.265** | 0.259 [0.148, 0.380] (0.114) | CV 0.739 |
| Brazil (101, 33) | 0.742 [0.661, 0.850] | 0.755 [0.623, 0.849] | −0.013 [−0.109, 0.177] | 0.088 | 0.500 [0.200, 0.800] (0.327) | CV 0.873 |

- Answer: yes for Italy only. Japan: no significant difference. Brazil: no significant difference vs lit_gbm, and real_full_gbm is worse than the CV screen alone (−0.131 [−0.247, −0.013]).
- False alarms at the transferred 5 % threshold: Italy 0.007, Brazil 0.088, Japan 0.265 (lit_gbm on Japan: 0.212). The threshold does not transfer to Japan.
- Precision@10 % CI above the base rate: Italy and Japan yes; Brazil no.
- Pair features alone (real_pair_gbm): 0.679 / 0.630 / 0.685 (Italy / Japan / Brazil). Adding them to the screens helps where repeated bidders exist (Italy, the only dataset with repeated markets in D2) and not elsewhere.
- Single CV screen: 0.630 / 0.739 / 0.873. A single screen beats every learned model on Japan and Brazil, so the learned models do not transfer across countries better than the simplest screen.
- No further real-data runs under this hash. Any change needs a new proposal and the user's approval.

## 2026-11-01 VAR-1: variant `previous` (full_gbm minus the within-firm null columns `_t`), validation

- Goal and hypothesis: `previous` = same model and feature groups as full_gbm with every column ending in `_t` removed. Hypothesis: the second null is what raised validation AUC in I1, so removing it should lower the result. Falsifier: the paired difference to full_gbm lies inside its CI.
- Change: new package `bidrig/detectors/` (`base.py` interface, registry and `GBMOn`; `previous.py`; `__init__.py`), a lazy registry lookup at the end of `models.make_design` (built-in names resolve first, so existing designs are unchanged), `tests/test_detectors.py` (9 tests), `scripts/run_variant_validation.py` (variant vs reference on the validation split only; `protocol.py` and `metrics.py` untouched).
- Tests: 57 pass (full suite), black and isort clean. Smoke (`--seeds 0-1 --scale 0.15 --n-boot 30`): previous 0.771 vs full_gbm 0.789, paired -0.018 [-0.042, 0.004]; too small to conclude.
- Command: `cd scripts && python run_variant_validation.py --variant previous --tag previous_v1 --seeds 0-9 --n-boot 300`. Files: `results/variant_previous_v1.{json,md}`, `results/logs/variant_previous_v1.log`. Feature version 3, cached tables.
- Outcome (validation, 10 seeds, 95 % CIs):
  - macro LOMO AUC: previous 0.848 [0.839, 0.855]; full_gbm 0.862 [0.853, 0.871]. Paired difference (previous - full_gbm) -0.014 [-0.019, -0.008]; the CI excludes 0.
  - macro precision@10 %: previous 0.788 [0.764, 0.805]; full_gbm 0.810 [0.794, 0.826].
  - Per scheme, paired differences with CIs excluding 0 (previous lower): complementary -0.021, price_fixing -0.019, partial_fringe -0.021, intermittent -0.015. CIs including 0: bid_suppression, cover_bidding, noisy_defecting, rotation. No scheme improved.
  - False alarms at the calibration threshold are indistinguishable: in 0.049 vs 0.051, size 0.075 vs 0.073, spread 0.051 vs 0.053.
- Result for the hypothesis: NOT falsified. The second null contributes, but the effect on the full model is small (about 0.014 macro AUC). The earlier large I1 gain (0.771 to 0.826) was for the dependence-only model; the full model already carried most of that signal through the literature screens.
- Correction to the stated expectation: the brief said removing the second null should give "about 0.77". That figure is the dependence-only model. For the full model the expected value is the v1 result (0.847), and the measured 0.848 matches it.
- Decision: the code is KEPT. Rule 8 (keep only a change that improves on the reference) does not fit an ablation variant whose job is to be compared with the reference; read literally it would revert `previous` because it is worse. The user should confirm this reading.
- Open point for freezing: `scripts/run_locked_test.py` hashes `bidrig/*.py` only, so edits to `bidrig/detectors/*.py` would not change a frozen design's hash. Before any locked run, the hash should include `bidrig/detectors/*.py` (an edit to the locked-run script, so it needs the user's approval).
- No locked run was made. Next: user approval to freeze `previous` (after the hash fix), then one locked run.

## 2026-11-01 FREEZE-1: design `previous` frozen (hash fix approved by the user)

- User approved: extend the design hash to include `bidrig/detectors/*.py`, then freeze `previous`. The locked run was NOT approved and was not made.
- Change: `scripts/run_locked_test.py` `design_hash` now hashes `bidrig/*.py` and `bidrig/detectors/*.py` (docstring updated); `tests/test_locked_hash.py` (3 tests: a detector-file edit changes the hash, a package-file edit and a different design name change it, and it works with no detectors folder). 60 tests pass; black and isort clean.
- Frozen hash for `previous`: 90b0cbe63f309f0e. Design: `docs/frozen_design_previous.md`. Git tag `freeze-previous`.
- Found while checking: the `full_gbm` hash recorded in locked run 1 (6cc622540eac3929) no longer matches `design_hash("full_gbm")` (4a954c909acec0c8) because source files changed after that run. The hash-based one-run guard would not refuse a repeat `full_gbm` locked run. A name-based guard would close this; not implemented (outside the approved edit). The locked test results for `full_gbm` are unaffected: that run used the earlier source.

## 2026-11-01 LOCKED run 2: previous (hash 90b0cbe63f309f0e, approved by the user, run once)

- Command: `cd scripts && python run_locked_test.py --design previous --note "frozen design previous (hash 90b0cbe63f309f0e), user approved the locked run 2026-11-01"` (seeds 0-9, 1000 bootstraps, 969 s). Files: `results/locked_2_previous.{json,md}`, `results/locked_runs.jsonl`, `results/logs/locked_previous.log`. The hash matched the freeze before the run.
- Macro LOMO AUC 0.856 [0.846, 0.866]; lit_gbm 0.803 [0.792, 0.812]; difference +0.053 [0.045, 0.060]. Against the single screens: +0.182 (rdalt) to +0.368 (gap), all CIs above 0. Macro precision@10 % 0.738 [0.719, 0.758].
- Criteria: C1 FAIL (same four schemes below 0.85 in at least one condition), C2 PASS (highest false-alarm rate 0.096 [0.066, 0.130] on unseen sizes; the point estimate is under 10 %, the interval is not), C3 PASS, C4 PASS.
- Per scheme, pooled AUC (worst condition), next to locked run 1 `full_gbm`: bid_suppression 0.728 (0.650) vs 0.744; complementary 0.955 (0.921) vs 0.971; cover_bidding 0.943 (0.916) vs 0.946; intermittent 0.850 (0.796 at unseen spreads) vs 0.871 (0.849); noisy_defecting 0.798 (0.729) vs 0.823; partial_fringe 0.664 (0.614) vs 0.672; price_fixing 0.956 (0.935) vs 0.971; rotation 0.952 (0.920) vs 0.961. The point estimate is lower than `full_gbm` for every scheme.
- False alarms, all-mechanism model: in 0.046, size 0.096, spread 0.079, markup_high 0.052, capacity 0.043, noisy 0.016. `full_gbm` run 1 had size 0.075 and spread 0.072. The worst leave-one-out models reach 0.123 (size) and 0.115 (spread).
- Uniform-markup control: AUC 0.487 [0.456, 0.515], alarm 0.044. Undetectable, as expected.
- Reading: consistent with validation (previous lower than `full_gbm` by about 0.014 macro AUC). The unpaired locked-test CIs overlap slightly (previous [0.846, 0.866], `full_gbm` [0.862, 0.878]), so they do not by themselves separate the two; a paired locked comparison would need `full_gbm` scored again on the test split, which is a repeat locked run and was not done.
- No further locked runs for this design.

## 2026-11-01 VAR-2 (pre-registered before any run): variant `stat_auc`, validation-tuned logistic model

- Goal: a plain logistic regression on standardised features, with the feature subset and penalty chosen to maximise validation AUC.
- Hypothesis: a simple linear model can match `full_gbm`, which would mean the boosting step adds little.
- Design: median imputation then standardisation (both fitted on the tuning split only), L2 logistic regression (lbfgs, max_iter 2000). Grid: subsets dep, lit_dep, lit_dep_seq, all (groups of FEATURE_GROUPS) x penalty C in {0.01, 0.1, 1, 10} = 16 configurations.
- Selection rule: the configuration with the highest macro leave-one-scheme-out AUC on the VALIDATION split, seeds 0-9, computed by the existing protocol (`score_split`, `evaluate`); ties go to the first configuration in grid order. The test split is never read during selection. The choice is made once by `scripts/select_stat_auc.py` and then frozen as constants in `bidrig/detectors/stat_auc.py` (so it is part of the design hash). `protocol.py` and `metrics.py` are untouched.
- Falsifier: at validation, `stat_auc` is below `full_gbm` by more than the paired CI. At the locked stage the criterion from the loop prompt applies: the locked-test AUC within the paired CI of `full_gbm`; a larger gap in either direction is reported as is.
- Caveat (mandatory): the settings are chosen by validation AUC and the same validation data then reports the result, so the validation number is optimistic and must be labelled "validation-tuned". The locked test is the unbiased estimate.
- Interpretation rule for step F, fixed in advance: as with `previous`, this is a comparison variant, so rule 8 is read as "keep the code; report whether the hypothesis survived".

## 2026-11-01 VAR-2 result: `stat_auc` (validation-tuned), selection and validation

- Selection (validation only, seeds 0-9, 16 configurations; `scripts/select_stat_auc.py --tag stat_auc_select_v1`; files `results/stat_auc_selection_stat_auc_select_v1.{json,md}`, log `results/logs/stat_auc_select_v1.log`): chosen `lit_dep`, C = 0.1, macro LOMO AUC 0.8639. Neighbours: lit_dep_seq 0.1 -> 0.8626, all 0.1 -> 0.8595, lit_dep 0.01 -> 0.8621, lit_dep 1 -> 0.8601; the best `dep`-only configuration reaches 0.8166. The optimum is an interior point of the grid, not a boundary. The values are point estimates (20 bootstrap resamples, unused); differences between the top configurations (about 0.001-0.004) are too small to read as meaningful.
- Frozen into `bidrig/detectors/stat_auc.py` as `CHOSEN = ("lit_dep", 0.1)` (43 features: lit and dep groups). A test ties the constant to the selection record.
- Tests: 69 pass (full suite); black and isort clean. Smoke selection (`--seeds 0-1 --scale 0.15`) ran end to end; its choice (all, 0.01) was a plumbing check and is not used.
- Validation vs reference (`cd scripts && python run_variant_validation.py --variant stat_auc --tag stat_auc_v1 --seeds 0-9 --n-boot 300`; files `results/variant_stat_auc_v1.{json,md}`, `results/logs/variant_stat_auc_v1.log`):
  - macro LOMO AUC: stat_auc 0.864 [0.856, 0.871]; full_gbm 0.862 [0.853, 0.871]. Paired difference +0.002 [-0.005, 0.009].
  - macro precision@10 %: 0.818 [0.797, 0.834] vs 0.810 [0.794, 0.826].
  - Per scheme, paired difference: rotation +0.011 [0.001, 0.021] (the only CI excluding 0); complementary -0.025 [-0.054, 0.001]; every other scheme's CI includes 0.
  - False alarms at the calibration threshold: in 0.054 vs 0.051, size 0.085 vs 0.073, spread 0.055 vs 0.053.
- Result for the hypothesis: NOT falsified. A logistic model on the lit and dep features matches `full_gbm` on validation (paired gap inside the CI), which suggests the boosting step adds little for these features.
- Caveat (mandatory): the configuration was chosen by validation AUC and the same validation data reports it, so 0.864 is optimistic ("validation-tuned"). The gap to `full_gbm` is selection-affected in this variant's favour. The locked test is the unbiased estimate.
- Decision: KEEP the code (comparison variant; rule 8 read as fixed in the pre-registration).
- Side finding: `design_hash` covers every file in `bidrig/detectors/`, so adding `stat_auc.py` changed the hash of `previous` (now 8be1ddcc72085b4d; locked as 90b0cbe63f309f0e). The locked run of `previous` is unaffected (it ran on the earlier source), but a repeat run of `previous` would not be refused by hash. This is the same gap as for `full_gbm`; a name-based guard, or hashing only a variant's own module plus the shared files, would fix it. Not implemented (needs approval).
- Proposed frozen design for `stat_auc`: hash 6a64930fd6bed238 (`docs/frozen_design_stat_auc.md`). No locked run made.

## 2026-11-01 LOCKED run 3: stat_auc (hash 6a64930fd6bed238, approved by the user, run once)

- Command: `cd scripts && python run_locked_test.py --design stat_auc --note "frozen design stat_auc (hash 6a64930fd6bed238), user approved the locked run 2026-11-01"` (seeds 0-9, 1000 bootstraps, 860 s). Files: `results/locked_3_stat_auc.{json,md}`, `results/locked_runs.jsonl`, `results/logs/locked_stat_auc.log`. The hash matched the proposal before the run.
- Macro LOMO AUC 0.862 [0.854, 0.869]; lit_gbm 0.803 [0.792, 0.812]; difference +0.059 [0.051, 0.068]. Against the single screens: +0.188 (rdalt) to +0.374 (gap), all CIs above 0. Macro precision@10 % 0.805 [0.789, 0.818].
- Criteria: C1 FAIL (the same schemes below 0.85 in at least one condition), C2 PASS, C3 PASS, C4 PASS.
- False alarms, all-mechanism model: in 0.041, size 0.044, spread 0.053, markup_high 0.048, capacity 0.055, noisy 0.012; worst leave-one-out models 0.057-0.071. Highest 0.055, below `full_gbm` run 1 (size 0.075).
- Per scheme, pooled AUC (worst condition) next to run 1 `full_gbm`: bid_suppression 0.751 (0.736) vs 0.744; complementary 0.939 (0.919) vs 0.971; cover_bidding 0.950 (0.937) vs 0.946; intermittent 0.863 (0.849) vs 0.871; noisy_defecting 0.821 (0.814) vs 0.823; partial_fringe 0.636 (0.624) vs 0.672; price_fixing 0.969 (0.961) vs 0.971; rotation 0.964 (0.959) vs 0.961. Lowest scheme: partial_fringe 0.636 (`full_gbm` 0.672); complementary is lower by 0.032.
- Uniform-markup control: AUC 0.541 [0.515, 0.567] (`full_gbm`: 0.478), alarm 0.049 [0.030, 0.071]. The AUC interval excludes 0.5 but the alarm rate equals the false-alarm target, so this is not detection; noted as a small difference from `full_gbm`.
- Validation-tuned check: the selection-time validation macro AUC was 0.864; the locked result is 0.862. The optimism from tuning on validation is about 0.002 here, negligible.
- Reading: versus run 1 `full_gbm` (0.870 [0.862, 0.878]) the point estimate is lower by 0.008 and the unpaired CIs overlap, so the locked test does not separate them; macro precision@10 % is higher for `stat_auc` (0.805 vs 0.766, CIs do not overlap). A paired comparison needs `full_gbm` rescored on the test split (a repeat locked run), not done. The loop-prompt criterion (locked AUC within the paired CI of `full_gbm`) cannot be evaluated exactly without that.
- No further locked runs for this design. Three locked runs now exist (`full_gbm`, `previous`, `stat_auc`); all three must be reported together.

## 2026-11-01 VAR-3 (pre-registered before any run): variant `rl_screens`, screen-subset selection by a bandit

- Goal: a detector that chooses its screen subset with a bandit, using the TUNING split only.
- Scope note (deviation from the brief's "RL" wording, flagged for the user): version 0 is a pure-exploration multi-armed bandit (successive halving) over a fixed family of six subsets, not PPO, and it selects ONE subset for all markets, not a per-market policy. Per-market selection and a PPO policy are later versions and need separate approval.
- Arms: lit; dep; lit+dep; lit+dep+change; lit+dep+seq; all groups (groups of FEATURE_GROUPS).
- Bandit: reward = out-of-fold AUC of the standard GBM (shared `GBM_PARAMS`) on the arm's features, 3-fold stratified CV on the training data passed to `fit`. Round 1 evaluates all six arms and keeps the best three; round 2 evaluates the survivors on a different CV split; the chosen arm has the highest mean reward over the rounds it was evaluated in (ties: first in arm order). The chosen arm is refitted on all training data. `fit` sees only the training split it is given; under leave-one-scheme-out the bandit therefore re-runs inside every fold, on data that excludes the held-out scheme. Validation and test are never used to choose the arm.
- Cost estimate: about 28 GBM fits per `fit`; validation needs 9 folds x 10 seeds x 28, about 2,500 fits, expected about 45 minutes (under the 2-hour approval threshold). The locked run would be similar.
- Hypothesis: a subset chosen from tuning data generalises to held-out schemes at least as well as the fixed `full_gbm` feature set.
- Falsifier: on validation, `rl_screens` is below `full_gbm` by more than the paired CI. If so, adaptivity loses and the variant is dropped.
- Interpretation rule for step F, fixed in advance: as with `previous` and `stat_auc`, this is a comparison variant, so the code is kept and the hypothesis outcome is reported.
- Diagnostic to run after validation: which arm the bandit picks on the full tuning split for each seed (`scripts/rl_screens_arms.py`; tuning split only).

## 2026-11-01 REF-1: modularisation (behaviour-preserving) and cleanup

- Request: clean the folder and modularise the code. No result files or docs were deleted.
- Before changing anything, reference outputs were saved from the unmodified code: `tests/golden/reference.json` (feature names and groups, all 53 feature values of four simulated markets, and the scores of 11 detectors on fixed synthetic data); `tests/test_golden.py` compares the refactored code with it (tolerance 1e-8).
- Features: `bidrig/features.py` (459 lines) became a package `bidrig/features/` with one module per group (`literature`, `dependence`, `participation`, `change`, `sequential`), plus `common`, `groups` (column order, `group_features`) and `extract` (`market_features`). Function bodies were moved verbatim; the public names are re-exported from `bidrig.features`.
- Detectors: the designs in `bidrig/models.py` moved into `bidrig/detectors/` as one registered module each (`gbm_groups`, `single_screen`, `tail_fused`) plus `config` (GBM settings) and `priors` (tail directions); `GBMOn` gained an optional monotone constraint so the monotone designs share it. 42 detectors are now registered by name. `bidrig/models.py` is a compatibility layer with no logic, so the frozen `protocol.py` and `metrics.py` are untouched.
- Verification: the golden test passes (feature values and the scores of all 11 reference detectors unchanged); full suite 90 passed, 1 skipped (the real-file test skips without the data; with `BIDRIG_REAL_DATA` set it passes, 4 passed).
- Hashes (a change to protocol scripts, flagged): `scripts/run_locked_test.py` `design_hash` now hashes every file under `bidrig/` recursively (a test covers subpackages), and `scripts/run_real_lodo.py` hashes the `bidrig/features/` package in place of the removed `features.py`. Any code move changes every hash, so the earlier frozen hashes (`full_gbm` 6cc622540eac3929, `previous` 90b0cbe63f309f0e, `stat_auc` 6a64930fd6bed238) cannot be recomputed from the current tree; the locked results were produced by the earlier code and are unaffected. The repeat-run gap (a design name already run is not refused) is still open.
- Anonymity: no user-specific path or name remains in `bidrig/`, `scripts/` or `tests/`. The real-data default folder is `data/real` (override with `BIDRIG_REAL_DATA`); `make_figures.py` reads local copies of the old-environment results in `results/old_env/`; `tests/test_no_identifying_paths.py` guards this.
- `pyproject.toml` now finds subpackages (`bidrig*`).
- Cleanup: Python caches removed (regenerable). Kept: the feature cache `cache/` (53 MB, gitignored, needed by every run), all of `results/` and `docs/`. Files that were deleted or added outside this session (`docs/Bid-Rigging_Detection_Project_Report.pdf`, `docs/report/*`, untracked `docs/bid_rigging_report.pdf`) were left as they are.

## 2026-11-01 VAR-3 result: `rl_screens` (screen-subset bandit), validation

- Tests: `tests/test_rl_screens.py` (6) and the full suite pass (90 passed, 1 skipped without the real data); smoke (`--seeds 0-1 --scale 0.15 --n-boot 30`) ran end to end (paired -0.014 on that tiny scale, not evidence).
- Validation (`cd scripts && python run_variant_validation.py --variant rl_screens --tag rl_screens_v1 --seeds 0-9 --n-boot 300`; files `results/variant_rl_screens_v1.{json,md}`, `results/logs/variant_rl_screens_v1.log`; about 50 minutes):
  - macro LOMO AUC: rl_screens 0.863 [0.855, 0.871]; full_gbm 0.862 [0.853, 0.871]. Paired difference +0.001 [-0.001, 0.003].
  - macro precision@10 %: 0.807 [0.795, 0.825] vs 0.810 [0.794, 0.826].
  - Per scheme, every paired difference is between -0.000 and +0.005 with CIs including 0 (partial_fringe +0.005 [-0.005, 0.014]).
  - False alarms: in 0.051 vs 0.051, size 0.078 vs 0.073, spread 0.053 vs 0.053.
- Diagnostic (`scripts/rl_screens_arms.py --tag rl_screens_arms_v1`, tuning split only; `results/rl_screens_arms_rl_screens_arms_v1.{json,md}`): over seeds 0-9 the bandit chose lit_dep in 5 seeds, lit_dep_change in 2, lit_dep_seq in 2 and all in 1. It does not simply pick the full set. The four subsets that contain both the literature and dependence groups score within about 0.01 of each other (out-of-fold AUC 0.85-0.90 by seed); single-group subsets score clearly lower (lit 0.79-0.83, dep 0.81-0.86).
- Result for the hypothesis: NOT falsified (the gap to full_gbm is inside the CI). But adaptivity shows no measurable value: the subsets it can choose between are nearly tied, in line with the earlier ablation (change scans and the sequential layer add nothing).
- Decision: KEEP the code (comparison variant, rule fixed in the pre-registration). Reported as a negative finding for "choosing screens helps".
- Limits of this version: one global subset for all markets (not per market), a bandit not PPO. A per-market policy remains untested.
- Proposed frozen design: hash 002a3d7267394d48 (`docs/frozen_design_rl_screens.md`). The locked run costs about 50 minutes (under the 2-hour threshold) and has not been made.

## LOCKED-4: rl_screens (2026-11-01)

Design hash 002a3d7267394d48 (frozen in docs/frozen_design_rl_screens.md), user approved, run once (1529 s).
Result: macro LOMO AUC 0.872 [0.863, 0.880], precision@10% 0.772 [0.757, 0.788], min mechanism AUC 0.678
(partial_fringe). Criteria: C1 fail (partial_fringe 0.678, bid_suppression 0.747), C2 pass, C3 pass, C4 pass.
Honest false alarms: all-mechanism model at most 0.082; worst leave-one-out model 0.106 on honest@size and
0.098 on honest@spread. Uniform-markup control AUC 0.478.
Validation said 0.863 (paired +0.001 vs full_gbm); the locked value is 0.872 vs 0.870 for full_gbm. The
locked runs are separate samples and were not paired, so the difference is not tested. Files:
results/locked_4_rl_screens.{json,md}.

## LIT-1: literature comparison on the validation split (2026-11-02)

- Hypothesis (written before any result): the published detection ideas we can re-implement
  from public bid data score below our four detectors on macro leave-one-mechanism-out AUC,
  with the supervised ML-on-screens method (`pub:ml_screens`) closest. Single screens and the
  Benford, mixture-cluster and isolation-forest baselines are expected to be near 0.5-0.7.
  The hypothesis is falsified if any published-method detector reaches an AUC whose interval
  overlaps `full_gbm`.
- Scope (user decisions): heavy methods (structural estimation, graph neural networks,
  convolutional networks) are cited, not implemented; methods needing costs, rebids or secret
  reserve prices (Porter and Zona, Chassang et al. / Kawai and Nakabayashi) are not
  approximated. Bajari and Ye (conditional independence tests) is left out for the same
  reason: it needs covariates beyond the public estimate, so any version would be an
  approximation.
- Change: `bidrig/features/baselines.py` (three adaptations: Benford digit test on bid gaps,
  randomisation test on tight bidder groups, co-bidding network group score),
  `bidrig/detectors/published_methods.py` (9 `pub:*` detectors), `scripts/run_literature_comparison.py`,
  `tests/test_published_methods.py`. Main feature columns are unchanged; the three new columns are
  appended (table columns 54-56). `FEATURE_VERSION` is now 5: a stale cache file named `feat_v4_*`
  from the earlier reverted epidemic-feature attempt exists with 57 different columns, so version 4
  must not be reused.
- Metrics: macro LOMO AUC with CIs, worst-scheme AUC, macro precision@10 %, TPR and balanced
  accuracy at the 5 % false-alarm threshold, highest false-alarm rate, paired AUC difference to
  `full_gbm`. Validation only; the test split is untouched. A locked run needs a frozen design and approval.
- Result (validation, seeds 0-9, 300 bootstrap draws; `results/literature_comparison_lit_cmp_v1.{md,json}`):
  hypothesis NOT falsified. Best published-method detector is `pub:ml_screens` (GBM on the
  literature screens), macro LOMO AUC 0.806 [0.795, 0.816] against `full_gbm` 0.862
  [0.853, 0.871]; paired difference -0.056 [-0.067, -0.047]. Single screens: relative distance
  0.676, variance 0.651; isolation forest 0.622, mixture cluster 0.592, Benford 0.582; the
  co-bidding network (0.508) and the Bayesian sequential statistic (0.494) are near chance.
  The randomisation group test scores 0.445 (worst scheme 0.228, bid_suppression): its sign is
  fixed on the pooled tuning split, so it is inverted on schemes where the tightest trio is not
  tighter than chance. Our four detectors are within 0.016 of each other (`stat_auc` 0.864,
  `rl_screens` 0.863, `full_gbm` 0.862, `previous` 0.848). No detector, ours or published,
  reaches 0.85 on partial_fringe (best 0.673). Highest false-alarm rate on any honest set is
  0.199 for relative distance and 0.238 for isolation forest (both exceed the 10 % limit).
- Caveats: these are our own simplified adaptations, not the authors' code or data, so the
  numbers say how the ideas behave on this benchmark, not how the papers' systems perform.
  Validation split only; no locked run of the `pub:*` detectors has been made.

## LIT-2: literature detectors on the real Japan / Italy / Brazil tenders (2026-11-02)

- Design: the frozen tender-level leave-one-dataset-out protocol of real run 1 (same features,
  labels, 5 % false-alarm threshold, block bootstrap), via `scripts/run_real_literature.py`.
  The simulator's market-level detectors cannot be applied (no collusive window in Japan, D2), so
  the published ideas are scored at tender level: variance screen = `single:scr_cv`, relative
  distance = `single:scr_rd`, ML on screens = `real_lit_gbm` (these three reproduce run 1 exactly),
  plus two new unsupervised detectors on the tender screens (mixture cluster, isolation forest).
  Benford, randomisation groups, co-bidding network and the sequential statistic are not defined
  for one tender's few bids and were not run.
- Result (`results/real_literature_1.md`): no published-method detector is clearly good. AUC
  Brazil / Italy / Japan: CV screen 0.873 / 0.630 / 0.739; mixture cluster 0.652 / 0.570 / 0.720;
  GBM on screens 0.755 / 0.635 / 0.674; isolation forest 0.483 / 0.430 / 0.505 (at or below
  chance). The mixture cluster flags almost nothing at the 5 % threshold (TPR 0-2 %).
- Caveats: one case study per country; Italy is an average-bid auction; the three-fold design has
  no locked test split. Our own simulator detectors were not run on the real data.

## LIT-3: simulator-trained detectors on the real tenders, windowed markets (2026-11-02)

- Design (set by me after the user said to run every detector, not leave n/a): all 13 detectors
  fitted on the simulated tuning split (seed 0, fold `all`), threshold at 5 % false alarms on
  simulated calib; real data cut into sliding windows of 30 consecutive tenders (step 5, all firms
  in the window), market features computed, each tender takes the nearest window's score;
  tender-level metrics and block bootstrap as in real run 1. Script
  `scripts/run_real_market_scoring.py`, results `results/real_market_scoring_1.{md,json}`.
  A per-tender market from the tender's own bidders was tried first and rejected: Japan's and
  Brazil's firms bid too rarely (median 2-4 usable tenders in 60-120).
- Result: the four simulator detectors do not transfer. AUC Brazil / Italy / Japan: previous
  0.738 / 0.414 / 0.565, rl_screens 0.707 / 0.432 / 0.483, full_gbm 0.691 / 0.476 / 0.448,
  stat_auc 0.635 / 0.596 / 0.559. Their 5 % thresholds, set on simulated markets, flag every
  window (false-alarm rate about 1.0). Best AUC per country: variance screen 0.897 (Brazil) and
  0.620 (Italy), isolation forest 0.732 (Japan). Detectors with AUC exactly 0.500
  (mixture cluster, randomisation groups in some countries) return constant scores on these
  windows.
- Caveats: real windows hold hundreds of firms against 10-22 in the simulator (20 %, 9 %, 30 %
  of feature cells missing for Brazil, Italy, Japan); Brazil has only 15 windows, so its
  intervals are unreliable (several points lie at the edge of their CI); the window size
  (30) and step (5) were not tuned; one simulator seed.

## IMP-1: improving our detectors on real Japan / Italy / Brazil (pre-registered 2026-11-02)

- Request: improve our four detectors' AUC on the three real datasets so they beat the others,
  without hurting anything else. Real data are small (101 / 278 / 1080 tenders) and I have
  already seen LIT-3 on them, so any choice made from real results is exploratory, not a
  confirmation. Guard rails: a fixed list of variants, all reported, none dropped; the test split
  and the locked protocol are untouched.
- Variants (fixed before running):
  - VA quantile map: each real window feature is replaced by the simulated tuning-split feature
    value at the same within-dataset rank (label-free; the detector and the simulation are
    unchanged).
  - VB fusion: `ens:<base>+cv`, the detector plus the variance screen as a sum of standardised
    scores (`bidrig/detectors/ensembles.py`); changes the detector, so it is also run on the
    simulated validation split.
  - VAB both.
- Hypotheses: VA raises real AUC for our detectors in at least two of three countries; VB raises
  Brazil and Japan; no variant of ours has a paired interval above `pub:variance_screen` in all
  three countries (i.e. "beats all others" is expected to fail).
- Success guard for VB (simulated validation, seeds 0-9): macro LOMO AUC no more than 0.01 below
  `full_gbm`'s, and highest false-alarm rate no larger than 0.10.
- IMP-1 results. Real windows (`results/real_variants_1.md`): fusion `ens:*+cv` lifts our detectors
  to the variance screen's level (Brazil 0.897, Japan 0.683 for full_gbm, previous, rl_screens;
  the base scores are near constant there, so the fused score is the screen). `ens:stat_auc+cv`
  is nominally highest (Brazil 0.921 with VA, Japan 0.730, Italy 0.695 with VA) but its paired
  intervals against the screen include zero. VA alone helps Japan (full_gbm +0.175
  [+0.090, +0.254], stat_auc +0.077 [+0.025, +0.139]) and is mixed in Brazil and Italy
  (full_gbm Brazil -0.082 [-0.212, +0.032]).
- Simulated guard (`results/literature_comparison_imp1_val.md`, validation, seeds 0-9): FAILED for
  every fusion. Macro LOMO AUC: stat_auc+cv 0.808, rl_screens+cv 0.794, full_gbm+cv 0.793,
  previous+cv 0.783 against full_gbm 0.862 (paired difference -0.053 to -0.079, intervals below
  zero; limit was -0.01). Highest false-alarm rates (0.082-0.098) stay under 0.10, so the
  false-alarm part of the guard passes; the AUC loss alone fails it.
- Conclusion: the fused detectors are NOT adopted as replacements. Hypothesis "beats all others"
  is falsified: no variant of ours is separated from the variance screen on real data. VA is
  safe for the simulator (it changes only real-data inputs) but helps reliably only in Japan.

## IMP-2: retraining on real-like sparse simulated markets (pre-registered 2026-11-02)

- Request: approved by the user ("ok start it now"). Cause of the real-data failure (LIT-3): real
  windows hold many firms with few bidders per tender, unlike the 10-22 firm simulator markets.
- Change: new splits `tuning_sparse`, `calib_sparse`, `validation_sparse` in `bidrig/datasets.py`
  (60-250 firms, 30 tenders, participation 2-15 %; same eight mechanisms, same honest model). The
  test split and every existing split are untouched. Not simulated: average-bid auctions (Italy)
  and price floors (Japan); they need simulator changes and are out of scope for this step.
- Designs compared, per detector (full_gbm, previous, stat_auc, rl_screens), seeds 0-2: `base`
  (fitted on `tuning` as before) and `pooled` (fitted on `tuning` plus `tuning_sparse`). Threshold
  at 5 % false alarms on the matching calib split.
- Hypotheses: (H1) pooled keeps macro LOMO AUC on the dense validation split within 0.01 of base
  (guard); (H2) pooled raises macro LOMO AUC on `validation_sparse`; (H3) pooled raises real-window
  AUC (Japan, Italy, Brazil; windows 30/step 5, as LIT-3) in at least two of three countries.
  The real evaluation is run once, only if H1 holds, and all outcomes are reported.
- IMP-2 results. Guard (`results/sparse_training_guard.json`, validation, seeds 0-2, macro LOMO
  AUC base -> pooled): dense full_gbm 0.852 -> 0.861, previous 0.843 -> 0.846, stat_auc
  0.856 -> 0.859, rl_screens 0.854 -> 0.860 (H1 holds: no loss); sparse full_gbm 0.787 -> 0.856,
  previous 0.819 -> 0.870, stat_auc 0.832 -> 0.843, rl_screens 0.782 -> 0.859 (H2 holds, except
  stat_auc whose gain is small and negative in seed 2). On sparse markets the base detectors
  false-alarm at 0.56-0.93 with the dense threshold; pooled brings that to 0.02.
- Real windows (`results/sparse_training_real.json`, tender AUC, mean of seeds 0-2, base -> pooled):
  Brazil full_gbm 0.727 -> 0.802, previous 0.678 -> 0.714, rl_screens 0.713 -> 0.803, stat_auc
  0.527 -> 0.277 (inverted); Italy 0.477 -> 0.473, 0.457 -> 0.466, 0.489 -> 0.451, stat_auc
  0.616 -> 0.618; Japan 0.496 -> 0.539, 0.507 -> 0.522, 0.535 -> 0.551, stat_auc 0.597 -> 0.570.
  H3 (improves in at least two of three countries): partly. Three of four detectors improve in
  Brazil and Japan, none in Italy, and the seed-0 paired intervals include zero in nearly all
  cases. Seed-to-seed spread is large (Brazil previous 0.435-0.862). No detector of ours beats the
  variance screen (Brazil 0.897, Italy 0.620, Japan 0.683); best pooled: 0.803, 0.618, 0.570.
- Conclusion: sparse-market training is a safe improvement that fixes false alarms and lifts
  sparse-market AUC, and moves real AUC up modestly in Brazil and Japan, but it does not close
  the gap to the variance screen. Italy (average-bid auction) and Japan (price floor) need
  simulator changes.

## IMP-3: shorter scoring windows on the real tenders (pre-registered 2026-11-02)

- Request: the user asked to improve our four detectors under the LIT-3 real-window table.
- Suspected cause (not yet tested): a 30-tender window mixes collusive and honest tenders, but the
  labels are per tender, so a window score blurs the label. Shorter windows should reduce that.
- Change: scoring windows only. Window 20 tenders, step 2 (20 is the smallest market size the dense
  simulator draws, so no feature leaves its training range). No detector, split or feature changes;
  ours use the IMP-2 `pooled` fits (guard already passed). One window size is fixed in advance: no
  size is chosen by looking at real labels. Published methods are re-scored the same way (fit on
  tuning seed 0) so the comparison stays like for like.
- Hypotheses: (H1) pooled AUC at window 20 is above window 30 (IMP-2 pooled, mean of seeds 0-2) for
  at least two of three countries, for at least three of four detectors. (H2) the ranking against
  the variance screen is reported whatever happens. Run once; all outcomes reported. Test split
  untouched; no real label is used for fitting.
- IMP-3 results (`results/window_scaling_20.json`, window 20/step 2, tender AUC, mean of seeds 0-2,
  pooled fits; window 30 from IMP-2 in brackets). Brazil: full_gbm 0.780 [0.802], previous 0.750
  [0.714], stat_auc 0.400 [0.277], rl_screens 0.761 [0.803]. Italy: 0.509 [0.473], 0.483 [0.466],
  0.594 [0.618], 0.488 [0.451]. Japan: 0.513 [0.539], 0.496 [0.522], 0.574 [0.570], 0.520 [0.551].
  H1 (at least three of four detectors better in at least two countries) fails: only `previous`
  (Brazil, Italy) and `stat_auc` (Brazil, Japan) rise in two countries; changes are small and
  mixed, well inside the seed spread. False-alarm rates stay 0.8-1.0 for full_gbm, previous and
  rl_screens. Variance screen again leads (0.883 / 0.638 / 0.692); isolation forest leads Japan
  (0.737). Conclusion: shorter windows do not fix the real-data gap, so label blur is not the main
  cause. Window 20 is not adopted.

## IMP-4: Italy-style and Japan-style auction rules in the simulator (pre-registered 2026-11-02)

- Request: approved by the user ("Yes, build it") after docs/simulator_auction_rules_design.md.
  Run size approved by the user: half-size new splits (scale 0.5), seeds 0-1 (about 1.6 h; a
  10 % build took 269 s for Italy and 87 s for Japan, so full size would have been about 4.8 h).
- Change: `MarketSpec.rule` (`first_price` default, `average_bid`, `price_floor`), `floor_ratio`,
  `cost_level` in `bidrig/simulator.py`; `ITALY` and `JAPAN` specs and splits `tuning_/calib_/
  validation_` + `italy`/`japan` in `bidrig/datasets.py`. Default options draw nothing, so every
  existing market is unchanged (`tests/test_golden.py` passes; `tests/test_auction_rules.py` new).
  Winner-based features are still computed as "lowest bid wins" for every rule: they are applied
  identically to simulated and real data, so detectors learn what honest and collusive markets
  look like under that feature definition. The eight collusion mechanisms are unchanged.
- Label-free calibration (`scripts/calibrate_rule_specs.py`; no collusion label read). Real
  (30-tender windows) vs simulated honest, 10th/50th/90th percentile. Italy bidders per tender
  35/70/100 vs 50/75/105; bid/estimate 0.78/0.83/0.90 vs 0.77/0.84/0.93; bid CV 0.012/0.044/0.072
  vs 0.034/0.043/0.052. Japan bidders 10/12/17 vs 8/12/18; bid/estimate 0.81/0.94/0.95 vs
  0.94/0.95/0.97; bid CV 0.003/0.007/0.068 vs 0.005/0.006/0.031. Known mismatches: Japan has no
  tenders with bid/estimate below 0.93 (real 10th percentile 0.81), Japan firms per window
  116-169 vs real 248-365 (the per-firm minimum participation of 0.05 forces fewer firms to
  reach 12 bidders), and real Italy bid CV is wider at both ends.
- Designs per detector (full_gbm, previous, stat_auc, rl_screens), seeds 0-1: `pooled` (IMP-2:
  tuning + tuning_sparse) vs `rules` (that plus tuning_italy + tuning_japan at scale 0.5).
  Thresholds at 5 % false alarms on the matching pooled calib splits.
- Hypotheses: (H1, guard) `rules` keeps dense macro LOMO AUC within 0.01 of `pooled` and the
  highest false-alarm rate on any honest set (dense, sparse, Italy, Japan) at or below 0.10;
  (H2) `rules` raises macro LOMO AUC on validation_italy and validation_japan; (H3) tender AUC on
  real windows (30/step 5, as LIT-3) rises in Italy and in Japan for at least three of four
  detectors; (H4, not expected) any of our detectors beats the variance screen / isolation
  forest in Italy or Japan. The real stage runs once, only if H1 holds; all outcomes reported.
  Test split untouched; no real label used for fitting or for choosing the specs.
- IMP-4 guard results (`results/rule_training_guard.json`, validation, seeds 0-1, macro LOMO AUC
  pooled -> rules; highest false-alarm rate over honest sets pooled -> rules). Dense: full_gbm
  0.860 -> 0.858 (FA 0.09 -> 0.13), previous 0.847 -> 0.846 (0.13 -> 0.15), stat_auc 0.862 ->
  0.856 (0.12 -> 0.09), rl_screens 0.857 -> 0.860 (0.11 -> 0.16). Sparse: +0.012, +0.001, +0.004,
  +0.013. Italy-style: 0.755 -> 0.929, 0.773 -> 0.950, 0.661 -> 0.857, 0.751 -> 0.936 (FA at most
  0.06 -> 0.00). Japan-style: 0.650 -> 0.797, 0.660 -> 0.782, 0.683 -> 0.793, 0.671 -> 0.805 (FA
  0.48-0.74 -> 0.02-0.06).
  H1: dense AUC loss is within 0.01 for all four (largest -0.006), but the highest honest-set
  false-alarm rate is above 0.10 for full_gbm, previous and rl_screens (0.13, 0.15, 0.16); the
  pooled baselines were already above it for previous (0.13) and rl_screens (0.11). Strictly,
  H1 fails on its false-alarm part. H2 holds. The real stage has not been run; it waits for the
  user's decision.
- User approved running the real stage despite the false-alarm part of H1 (2026-11-03).
- IMP-4 real results (`results/rule_training_real.json`, tender AUC, windows 30/step 5, mean of
  seeds 0-1, pooled -> rules). Brazil: full_gbm 0.790 -> 0.813, previous 0.689 -> 0.796, stat_auc
  0.275 -> 0.627, rl_screens 0.797 -> 0.843. Italy: 0.471 -> 0.425, 0.469 -> 0.400, 0.614 ->
  0.601, 0.465 -> 0.390. Japan: 0.541 -> 0.505, 0.528 -> 0.472, 0.562 -> 0.615, 0.549 -> 0.513.
  Seed-0 paired differences mostly include zero; only Japan stat_auc (+0.047 [0.016, 0.083]) is
  significantly up and Japan rl_screens (-0.104 [-0.176, -0.005]) significantly down. False
  alarms at the matching threshold stay at 1.00 in Italy and Japan.
  H3 fails: Italy fell for all four detectors and Japan fell for three of four. H4 fails: no
  detector beats the variance screen (Italy 0.620) or isolation forest (Japan 0.732). Brazil
  (not a target of this change) rose for all four. Conclusion: matching the Italy/Japan auction
  rules in the simulator makes detectors much better on simulated Italy/Japan markets (guard) but
  does not transfer to the real tenders; the simulated markets still differ from the real ones in
  ways the label-free statistics did not capture. Not adopted for Italy/Japan.

## IMP-5: `cv_hybrid`, a fifth variant that adds a known bid-spread screen (pre-registered 2026-11-03)

- Request: approved by the user ("sure go ahead") after a discussion of provenance and tuning.
- What it is: `stat_auc` fused with the coefficient-of-variation screen (the literature screen
  `pub:variance_screen`; per-tender CV on real tenders) by summing equal-weight standardised
  scores. It is registered as `cv_hybrid` and equals `ens:stat_auc+cv` on simulated markets. The
  write-up must credit the screen as a known method and report its contribution separately: the
  screen alone, `stat_auc` alone, and the hybrid.
- Provenance and selection: earlier real runs (run 1, LIT-2, LIT-3, IMP-1) already showed this
  screen is the strongest single signal on Brazil and Japan, so the real labels have informed
  the choice of adding it. The base detector `stat_auc` is chosen from simulated validation only
  (IMP-1: best of the four fusions, macro LOMO AUC 0.808). Weights are equal and fixed; no value
  is tuned. The real tenders are scored once.
- Real scoring (per tender): detector part = the `stat_auc` window score (windows 30/step 5,
  IMP-2 pooled fit, seeds 0-2) assigned to each tender as in LIT-3; screen part = minus the
  tender's own CV (the sign is the one fitted on simulated tuning data, checked in the script),
  tenders with fewer than three bids take the dataset median. Each part is standardised within
  its dataset (label-free, transductive) and the two are summed.
- Hypotheses: (H1, cost, disclosed whatever happens) the hybrid lowers simulated macro LOMO AUC
  by roughly 0.05-0.08 versus `stat_auc` (dense and sparse validation, pooled fits, seeds 0-2);
  this is a trade-off, so `cv_hybrid` is offered as an extra variant and does not replace the four.
  (H2) the hybrid's real tender AUC is above `stat_auc` alone in all three countries. (H3) it is at
  least as good as the screen alone minus 0.02 in all three countries. (H4, stated, not claimed in
  advance) it is above the best simple screen in each country (Brazil 0.897, Italy 0.620,
  Japan 0.732 in LIT-3). All outcomes reported.
- IMP-5 results. Simulated cost (`results/cv_hybrid_sim.json`, pooled fits, seeds 0-2, macro LOMO
  AUC stat_auc -> cv_hybrid): dense 0.859 -> 0.795 (-0.063; worst scheme 0.633 -> 0.558), sparse
  0.843 -> 0.820 (-0.024); highest honest-set false alarms 0.12 -> 0.16 and 0.04 -> 0.06. H1
  holds as expected: the hybrid costs simulated accuracy.
  Real tender AUC (`results/cv_hybrid_real.json`, mean of seeds 0-2; bootstrap CIs and paired
  differences from seed 0). Brazil: stat_auc 0.277, screen alone 0.894, cv_hybrid 0.617. Italy:
  0.618, 0.630, 0.626. Japan: 0.570, 0.739, 0.680. Paired (seed 0) hybrid - stat_auc: Brazil
  +0.299 [0.182, 0.401], Italy +0.028 [-0.142, 0.242], Japan +0.118 [0.066, 0.167]; hybrid -
  screen: Brazil -0.297 [-0.368, -0.040], Italy +0.002 [-0.001, 0.005], Japan -0.072 [-0.142,
  -0.010].
  H2 holds (hybrid above stat_auc in all three, significantly in Brazil and Japan). H3 fails in
  Brazil and Japan (hybrid is significantly below the screen alone). H4 fails: the hybrid is below
  the best simple screen in Brazil and Japan; in Italy it equals it (0.626 vs 0.620-0.630).
  Finding: the screen alone, with a fixed sign and no training on real data, scores 0.894 / 0.630 /
  0.739 and beats every simulator-trained detector; adding `stat_auc` to it makes real accuracy
  worse in Brazil and Japan. The screen is a known literature method, so its scores are not
  evidence for our detectors.
- IMP-5 dropped at the user's request (2026-11-03): `cv_hybrid` is removed from the code
  (registration, test and `scripts/run_cv_hybrid.py`; all remain in commit 897cff0). The results
  and the entry above stay as the record of what was tried. The hybrid is not offered as a
  variant. The spread screen is kept in the tables as a credited literature baseline, not as one
  of our detectors.

## IMP-6: a per-tender detector trained on simulated per-tender labels (pre-registered 2026-11-03)

- Request: the user asked to (1) drop `cv_hybrid`, (2) keep the spread screen as a credited
  baseline, (3) write the honest result, (4) try a real improvement. The user's request to claim
  the screen as ours and to build a detector to match its real-data numbers was declined: the
  screen is a published method, and fitting a detector to reproduce real scores is tuning on the
  test labels.
- Why: the real labels are per tender, but our detectors score windows (IMP-3 only shortened
  them). The simulator records which tenders a cartel acted in (`Market.active`), so a per-tender
  detector can be trained without any real label.
- Design (fixed before any run): rows are tenders of simulated markets from `tuning`,
  `tuning_sparse`, `tuning_italy` and `tuning_japan` (rules splits at scale 0.5), seeds 0-1.
  Features: the seven literature screens of the tender's own bids (`tender_screens`: cv, skew,
  kurt, rd, rdalt, gap, spread), each replaced by its percentile within its market (real: within
  its dataset), the scaling used in run 1. Label: the cartel acted in this tender. Two models,
  logistic regression and the repository GBM; the one with the higher simulated validation macro
  leave-one-mechanism-out tender-level AUC (dense, sparse, Italy-style, Japan-style validation,
  mean) is the only one scored on the real tenders. No real label is used for fitting, scaling or
  choosing.
- Hypotheses: (H1, report) simulated validation tender-level macro AUC by set. (H2) real tender
  AUC above `full_gbm`'s IMP-2 pooled mean (Brazil 0.802, Italy 0.473, Japan 0.539) in all three
  countries. (H3, not expected) within 0.02 of or above the spread screen alone (0.894 / 0.630 /
  0.739) in at least two countries. Run once; all outcomes reported. Test split untouched.
- IMP-6 results. Simulated (`results/tender_detector_sim.json`, tender-level macro LOMO AUC,
  validation, seed 0): logistic 0.507 (dense 0.507, sparse 0.506, Italy-style 0.520, Japan-style
  0.498), GBM 0.622 (0.607, 0.649, 0.668, 0.565); GBM chosen. A tender's own screens carry little
  cartel signal in the simulator. Real tenders (`results/tender_detector_real.json`, AUC with
  block-bootstrap CI): Brazil detector 0.639 [0.541, 0.734] vs screen alone 0.894 [0.830, 0.965],
  difference -0.255 [-0.397, -0.131]; Italy 0.453 [0.269, 0.581] vs 0.630 [0.464, 0.792], -0.177
  [-0.360, -0.047]; Japan 0.578 [0.515, 0.630] vs 0.739 [0.673, 0.794], -0.161 [-0.244, -0.080].
  H2 fails (above IMP-2 full_gbm only in Japan: 0.578 vs 0.539; below in Brazil 0.802 and Italy
  0.473). H3 fails: significantly below the screen alone in all three countries.
  Conclusion: scoring each tender on its own, with a model trained on simulated per-tender
  labels, does not help. Combining the screens with a learned model is worse than the single
  spread screen with a fixed direction. Window-level scoring was therefore not the main cause.
  The pre-registered design is kept; no variant was tried after seeing the real scores.

## IMP-7: the CV screen as a fifth, credited entry (2026-11-03)

- Request: the user asked for a fifth variant that performs as well on the real tenders as the
  best screen, with "some amount of novelty" while keeping the same results. Declined as stated:
  a change that leaves the results identical adds no new method, so presenting it as one would
  misstate the work, and building a variant to match real-data scores is tuning on the test
  labels. Done instead (option 1 agreed with the user): the coefficient-of-variation (CV) screen
  is added to the toolkit as a credited literature baseline in `bidrig/tender_screen.py`
  (`cv_screen_scores`), with `tests/test_tender_screen.py` and
  `scripts/real_data/run_cv_screen_baseline.py`.
- What it is: a published bid-rigging screen applied to one tender at a time: minus the
  within-dataset percentile of the tender's CV of bids; tenders with fewer than three bids take
  the median. Direction fixed (low CV suspicious; the simulated fit of `pub:variance_screen`
  agrees); no fitting, no tuning, no label used. It is not one of our detectors and is not claimed
  as new.
- Result (`results/real/cv_screen_baseline.json`, tender AUC with block-bootstrap CI): Brazil
  0.894 [0.830, 0.965], Italy 0.630 [0.464, 0.792], Japan 0.739 [0.673, 0.794]; identical to the
  IMP-5 and IMP-6 reference. Its original literature source still has to be checked and cited.
- Naming: earlier messages called this the "spread screen". The repository also has a different
  screen named `spread`; this entry is the CV screen.

## IMP-8: multi-detector benchmark imported from the remote branch (2026-11-03)

- Source: remote `version-4-detectors` commits d8578ec and 671a289 ("comparing 29 different metric
  combinations", "... real data + report"), cloned and compared by file. These are not results
  produced or re-run in this session; they are copied unchanged except where noted.
- Added (nothing existing was overwritten): `bidrig/detectors/multi_detector.py`,
  `tests/test_multi_detector.py`, `scripts/benchmark/run_multi_detector_benchmark.py` and
  `scripts/real_data/run_real_multi_detector_benchmark.py` (headers and result folders adapted to the
  current layout), `docs/multi_detector_changes.md` (was `changes.md`), `docs/Metric_comparison_report.pdf`,
  and the result files under `results/multi_detector/`. The detector module is registered in
  `bidrig/detectors/__init__.py`; the new tests (7) pass.
- Not taken from the remote: its `.gitignore` (it would ignore `results/logs/` and `*.zip`), its
  `bidrig/realdata.py` data-folder search, its `bidrig/models.py` re-exports, and the smoke-test file
  `validation_smoke_test.*` (removed earlier as a smoke test). The two plan documents deleted earlier
  also exist on the remote and were not restored.
- Not independently checked: the benchmark numbers in `results/multi_detector/` were produced by the
  remote session's runs and have not been rerun or verified here.

## IMP-9: an adaptive cartel agent against our four detectors (2026-11-08)

- Request: the user asked for a more multi-agent demo scene instead of reusing the old RL environment (its
  cartels collapsed and our detector did not transfer to it, E1 and E2).
- Design: `demo/backend/agent.py`, trained by `scripts/tools/train_cartel_agent.py`. A cover-bidding cartel
  of 4 firms among 12, 30 tenders. The agent picks one of 25 settings (winner inflation up to 2, 5, 10, 15
  or 25 %; cover gap up to 1, 3, 8, 15 or 25 %) with UCB1 (exploration scale 0.3), one fresh market per
  try, 500 tries on seeds from 1000. Reward, a stated proxy: the mean winner inflation if none of our
  four detectors alarms at the end of the market, else 0. The regulator is our four detectors, frozen,
  fitted on the simulated tuning split (seed 0) with 5 % false-alarm thresholds; it does not adapt back.
- Result (`demo/backend/agent_policy.json`; evaluated on markets 5000 to 5059, never trained on): default cartel evaded all four detectors in 13.3% of 60 held-out markets (expected overcharge 1.3%); learned cartel (winner inflation up to 25%, cover gap up to 25%) in 68.3% (expected overcharge 12.8%).
  A first run with 150 tries and gaps up to 8 % picked a poor setting (3.3 % evasion held out) because the
  bandit explored almost uniformly; it was rerun once with a wider gap grid, a smaller exploration scale and
  500 tries (both were set before the second run, not chosen by held-out results).
- Reading: in this simulator, our detectors are evaded most of the time by a cartel that spreads its cover
  bids widely, and the amount of inflation matters much less than the spread of the cover bids (per-setting
  rates are in the policy file). The chosen setting is on the edge of the grid, so a larger grid might do
  better. Limits: one scheme and size, 12 firms, 30 tenders, 60 held-out markets (about 6 points of standard
  error), a proxy reward, no adaptation by the regulator, simulated data only. Not a claim about real cartels.
- Tests: `tests/test_demo_agent.py` (agent logic on a toy regulator, and consistency of the recorded policy
  with its own trajectory); the guided tour has a fifth story generated from the policy and re-verified.

## IMP-10: an arms race, a learning cartel against a regulator that retrains (2026-11-08)

- Design: `aamas_upgrade/arms_race.py` (loop), `aamas_upgrade/real.py` (our four detectors as the regulator),
  `aamas_upgrade/run_arms_race.py` (runner). 6 rounds, 250 cartel tries per round (UCB1 over the 25
  cover-bidding settings of IMP-9). After each round the regulator adds every market the cartel played that round
  (all labelled collusive), refits the four detectors on the simulated tuning split plus all examples so far, and
  re-sets each detector's alarm threshold for 5 % false alarms on the fixed honest calibration split. Held-out
  checks use 60 fresh markets per rate (cartel seeds 50000+, honest seeds 60000+, training seeds
  below 50000; the loop refuses overlapping ranges). Everything was set before the run; run once.
- Result (`aamas_upgrade/results/arms_race.json`, 806 s): the cartel's chosen setting was the same every round (winner inflation up to 25%, cover gap up to 25%, the edge of the grid). Its evasion of fresh markets fell from 65% against the original regulator to 47% after one retraining, then stayed between 38% and 43% for the next 5 rounds; the default cartel was evading 3% by the end. Honest markets with no alarm fell from 80% to 57%. Per round, cartel evasion
  against the regulator it trained against then after the update: round 1: 65% to 47% (honest no-alarm 80% to 68%); round 2: 47% to 38% (honest no-alarm 68% to 67%); round 3: 38% to 43% (honest no-alarm 67% to 67%); round 4: 43% to 40% (honest no-alarm 67% to 68%); round 5: 40% to 38% (honest no-alarm 68% to 65%); round 6: 38% to 42% (honest no-alarm 65% to 57%).
- Reading: retraining on the cartel's markets cut the learned cartel's evasion by about a third in the first round
  and caught almost all of the default cartel, but did not close the hole: the evasion stayed near 40 % for the
  remaining rounds. The no-alarm rate on honest markets fell, so part of the regulator's gain is more false alarms
  (four detectors at 5 % each; "no alarm" means none of the four alarms). Differences between rounds 2 to 6 are
  within the noise of 60 markets (about 12 points).
- Limits: the cartel's best setting is on the edge of the grid, so a wider grid might give it more room and
  the cartel never changed its choice, which may reflect the grid, not the cartel; a regulator that also changes
  its features or its detectors was not tried; one scheme, size and market shape; the cartel's reward is a proxy;
  simulated data only; one run, no repeat seeds yet.

## IMP-11: arms race repeated over seeds and on a wider grid (2026-11-08)

- Design: same loop as IMP-10 (`aamas_upgrade/arms_race.py`), now with a `grid` option (5x5 as before, or 8x8 over
  5 to 40 % for both knobs, 64 settings) and a `seed_shift` that moves training, cartel held-out and honest
  held-out seeds together (multiples of 100,000, so repeats never overlap). Batch: `aamas_upgrade/run_repeats.sh`;
  combined by `aamas_upgrade/aggregate_repeats.py` into `aamas_upgrade/results/arms_race_repeats.json`. 5x5: the
  IMP-10 run plus 4 new seeds, 6 rounds x 250 tries. 8x8: 3 seeds, 6 rounds x 400 tries. Chosen before running; no run
  was dropped or rerun. Every run starts from the same initial regulator, so repeats vary the cartel's search and the
  test markets, not the regulator's fitting.
- Result, 5x5 (5 runs, mean with range over runs): learned-cartel evasion of fresh markets 67% (65 to 68%)
  against the original regulator, 51% (47 to 57%) after the first retraining, 43% (35 to 53%) after the last; mean of
  rounds 2 to 6 43% (39 to 49%). Default cartel after the last update 8% (3 to 13%). Honest markets with no alarm 87%
  (80 to 88%) at first, 68% (57 to 75%) at the end. The cartel's best setting was on the grid edge in 5 of 5 runs.
- Result, 8x8 (3 runs): evasion 78% (72 to 85%) against the original regulator, 38% (33 to 42%) after the first
  retraining, 24% (17 to 32%) after the last; rounds 2 to 6 29% (22 to 35%). Default cartel 17% (10 to 23%) at the
  end. Honest no-alarm 84% (78 to 90%) at first, 68% (65 to 72%) at the end. The best setting was inside the grid
  (not on the edge) in 3 of 3 runs, at inflation 30 to 35 % and gap 25 to 30 %.
- Reading: the roughly 40 % evasion floor of IMP-10 repeats on the 5x5 grid (35 to 53 % over five runs), but it is
  partly a grid effect: on the wider grid the retrained regulator held the cartel to about 24 %. We did not test why;
  one possible reason is that the 8x8 runs show the regulator many more varied cartel examples (more
  tries, more settings), but that is a guess. Retraining costs honest-market quiet in both grids (about 87 and 84 % down
  to 68 %). With only 3 wide runs the range (17 to 32 %) is wide, and runs on the two grids use different cartel
  options, so the two evasion levels are not a like-for-like comparison.
- Limits: the regulator's fitting is not varied across repeats; one scheme, size and market shape; 60 held-out markets
  per rate (about 6 points standard error); the cartel's reward is a proxy; the default cartel on the 8x8 runs
  evades more (17 %) than on 5x5 (8 %), unexplained; simulated data only.

## IMP-12: the buyer's side, three auction rules with and without a cartel (2026-11-08)

- Design: `aamas_upgrade/buyer.py` (price and bootstrap), `/api/buyer` in `aamas_upgrade/backend/app.py`,
  `service.SimRequest.rule` (new optional field, default `first_price`, which leaves every existing market
  unchanged; tested). For each rule, 20 honest markets (seeds 9300+), 20 default-cartel markets (9400+) and 20
  markets of the learned cartel of IMP-9 (9500+), 12 firms, 30 tenders, cartel of 4. The price of a market is the
  mean over tenders of winning bid / public estimate; "extra paid" is the cartel kind's mean price over the honest
  mean under the same rule, minus 1, with a 95% bootstrap interval (2000 resamples, fixed seed). Alarm rate is the
  share of markets where any one of our four detectors alarms at the project's 5% thresholds. Run once, results in
  `aamas_upgrade/results/buyer_rules.json`; the markets were not used to train or tune anything.
- Result (price as % of the estimate; extra paid for the learned cartel; alarm rates honest / default cartel / learned
  cartel):
  first price: honest 98.6%, learned cartel 103.8%, extra +5.3% (-0.4 to +11.7); alarms 10% / 95% / 50%.
  average bid: honest 115.4%, learned cartel 122.7%, extra +6.3% (+2.1 to +10.6); alarms 15% / 100% / 55%.
  price floor: honest 102.9%, learned cartel 106.9%, extra +3.9% (-0.2 to +8.4); alarms 50% / 100% / 50%.
  The default cartel's extra price was +1.0% (-4.9 to +7.1) under first price, -2.7% (-7.5 to +2.1) under average bid
  and +0.2% (-3.8 to +4.4) under price floor.
- Reading: in these simulated markets the rule changes what an honest market costs the buyer far more than the
  learned cartel adds (average bid costs about 17% more than first price with no cartel at all), and the learned
  cartel's extra price is small and its interval includes 0 in two of the three rules. Our detectors (trained on
  first-price markets) alarm on half of the honest price-floor markets, so under that rule an alarm says little; this
  matches the earlier finding in IMP-4 that first-price-trained detectors do not carry over to Japan-style markets.
  The default cartel barely raises the price, which fits its small cover gap and is why it is easy to catch rather
  than costly.
- Limits: one cartel size and one market shape, 20 markets per kind (intervals are wide), the average-bid and
  price-floor rules are simplified simulator rules, not the real procurement rules, and honest bidders do not
  re-optimise their bids for the rule beyond what the simulator does; no claim about real procurement.

## IMP-13: cartel members as learning agents who can defect (2026-11-08)

- Design: `aamas_upgrade/defect.py` (rules and learners), `aamas_upgrade/run_defection.py` (study). Each cartel
  member is an independent tabular Q-learner (state: designated winner or cover x price war or not; actions: comply
  or defect; epsilon-greedy falling from 0.3 to 0.02, learning rate 0.1, discount 0.9). Our assumptions: the
  designated winner's margin is shared equally among compliant present members when the cartel wins; a defector that
  wins keeps its margin; a defecting designated winner bids honestly, a defecting cover member undercuts the
  designated winner by 0.2% (never below cost + 0.3%); after any defection everyone bids honestly for 0, 3 or 10
  tenders. Cartel of 4 among 12 firms, and all 12 firms; 30 tenders; default cover parameters. Each learning run trains
  on 500 fresh markets (seeds 70000+) and is tested greedily on 60 other markets (seeds 80000+) against our four
  detectors at their project thresholds; 3 learning seeds per setting. Baselines on the same test markets: imposed
  cartel (everyone always complies) and no cartel. Chosen before running; run once;
  `aamas_upgrade/results/defection.json`.
- Result (mean over 3 learning runs, range in brackets; baselines in the last two rows). Size 4: no enforcement
  defection 50% (42 to 54), price 98.3% of estimate, alarm 54% (52 to 58); 3-tender war defection 78% (65 to 92), war
  63% of tenders, price 98.0%, alarm 28% (23 to 32); 10-tender war defection 81% (71 to 100), war 76%, price 98.0%,
  alarm 16% (15 to 17). Size 12: no enforcement defection 98% (96 to 99), price 96.1%, alarm 76% (73 to 78); 3-tender
  war defection 86% (80 to 96), war 73%, price 97.3%, alarm 46% (40 to 52); 10-tender war defection 82% (66 to 92),
  war 90%, price 97.5%, alarm 24% (22 to 27). Baselines, size 4: imposed cartel price 100.2%, member payoff 0.0081 per
  tender, alarm 83%; no cartel price 97.9%, payoff 0.0091, alarm 12%. Size 12: imposed cartel price 107.0%, payoff
  0.0190, alarm 100%; no cartel price 97.2%, payoff 0.0107, alarm 12%. Learners' member payoff: 0.006 to 0.011.
- Reading: under these incentives the learning members defected in every setting, so the cartel did not hold: the
  price paid was close to the honest price (the imposed full cartel raised it by about 10%), and member payoffs
  were close to the honest payoff, far below the imposed full cartel's. Longer price wars lowered how often the
  detectors alarmed (they make the market look honest) rather than raising compliance: with a 10-tender war the
  markets were in a war 76 to 90% of the time. With no enforcement the detectors still alarmed on 54 to 76% of
  markets although the price harm had mostly gone.
- Limits: the result follows from our payoff split (equal sharing, a winner-takes-all defection) and the enforcement
  rule; small tabular learners with one learning rate and one discount; no equilibrium analysis of the repeated
  game; learning runs differ (for example defection 42 to 54% over three seeds with no enforcement); the war share
  is the same across seeds within a setting because the test markets are the same and defection starts at once;
  one cover scheme, two sizes, simulated markets, no claim about real cartels.

