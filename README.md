# bidrig: a bid-rigging detection benchmark

A simulator of repeated first-price procurement tenders with persistent bidders, a library of
imposed collusion mechanisms, market-level detectors, and a locked evaluation protocol
(leave-one-mechanism-out, held-out market sizes and cost spreads, 10 seeds, bootstrap CIs).

Status (2026-11-03): four locked test runs, one per frozen detector. For each, three of the
four pre-registered criteria are met; C1 (every held-out mechanism at AUC ≥ 0.85) is not. By
the project's own criteria this is not publication-ready. See `docs/experiment_log.md` for every
run and `docs/claims_table.md` for what is supported.

| detector (locked run) | macro LOMO AUC [95 % CI] | macro precision@10 % | C1 | C2 | C3 | C4 |
|---|---|---|---|---|---|---|
| `full_gbm` (run 1) | 0.870 [0.862, 0.878] | 0.766 | no | yes | yes | yes |
| `previous` (run 2): without the within-firm null | 0.856 [0.846, 0.866] | 0.738 | no | yes | yes | yes |
| `stat_auc` (run 3): validation-tuned logistic model | 0.862 [0.854, 0.869] | 0.805 | no | yes | yes | yes |
| `rl_screens` (run 4): screen-subset selection by a bandit | 0.872 [0.863, 0.880] | 0.772 | no | yes | yes | yes |

Code layout and how to add a detector: `CLAUDE.md`.

## Since the locked runs (2026-11-02 and 2026-11-03)

On simulated validation markets our four detectors lead nine adapted published methods (macro
LOMO AUC 0.848 to 0.864 against 0.806 or lower, `docs/results_summary.md`). On the real
Brazil, Italy and Japan tenders none of them beats the coefficient-of-variation (CV) bid screen,
a published method kept as a credited baseline (`bidrig/tender_screen.py`, not one of our
detectors): tender AUC 0.894, 0.630 and 0.739. Six attempts to close the gap are logged as IMP-1
to IMP-6 in `docs/experiment_log.md`: sparse-market training helped Brazil by about 0.1 and left
Italy flat; shorter windows, simulated Italy and Japan auction rules, a screen hybrid and a
per-tender detector did not help. Results, positives and negatives: `docs/results_summary.md`.

## Locked result for `full_gbm` (run 1, seeds 0-9, 95 % bootstrap CIs)

| criterion | result | met |
|---|---|---|
| C1 LOMO AUC ≥ 0.85 per mechanism, incl. unseen sizes/spreads | rotation, price fixing, complementary, cover ≥ 0.92 in every condition; intermittent 0.849 (unseen spreads); noisy/defecting 0.823; bid suppression 0.744; partial cartel with fringe 0.672 | no |
| C2 FA ≤ 10 % on every honest set | max 0.075 [0.050, 0.105] (unseen sizes) | yes |
| C3 beats literature baselines, CI excluding 0 | macro AUC 0.870 vs lit GBM 0.803, difference +0.067 [0.060, 0.074]; vs single screens +0.196 to +0.382 | yes |
| C4 precision@10 % above base rate (0.167), CI excluding it | lowest 0.378 [0.335, 0.418] | yes |

Uniform-markup negative control: AUC 0.478 [0.450, 0.503], as expected for an
identification limit.

## Quick start

```bash
pip install -r requirements.txt
python -m pytest -q
python scripts/benchmark/check_determinism.py
python scripts/benchmark/build_features.py --seeds 0-9
python scripts/benchmark/run_validation.py --tag first --designs full_gbm,knowledge_gbm,dep_gbm
```

`scripts/benchmark/run_locked_test.py` runs the test split once per frozen design and refuses repeats.

## Benchmark

- Markets: 6-30 firms, 20-60 tenders, randomised cost spread, estimate noise, participation,
  specialisation, capacity backlog, honest uniform markups of 0-25 %.
- Mechanisms (in scope): rotation, cover bidding, complementary bidding, price fixing (three
  levels), partial cartel with a fringe, noisy/defecting cartel, intermittent cartel, bid
  suppression. Negative control (out of scope): uniform-markup collusion.
- Detectors: literature screens (CV, skewness, kurtosis, relative distance, RD-alt, gap,
  spread) alone and in a GBM; identity-dependence features standardised against two
  within-market nulls (within-tender and within-firm shuffles); participation features;
  within-market change scans; a sequential layer (CUSUM, HMM filter); GBM combinations,
  ablations, a knowledge-directed tail score and monotone variants.

## Limitations

- Real data: one tender-level leave-one-dataset-out run on Japan, Italy and Brazil
  (García Rodríguez et al. 2022). Pair features beat the screens on Italy only (+0.144
  [0.078, 0.234] AUC). On Japan and Brazil a single CV screen does as well or better, and
  the alarm threshold did not transfer to Japan (26.5 % false alarms). See
  `results/real/real_lodo_1.md`. Later simulator-trained detectors do not beat the CV screen on
  any of the three countries (`docs/results_summary.md`); the Italy interval for the screen
  includes chance.
- Small cartels inside a competitive fringe, bid suppression (when held out) and noisy or
  defecting cartels are not detected at AUC ≥ 0.85.
- Change scans (single-change and epidemic) and the HMM/CUSUM layer added no measurable
  power on validation.
- Market-level scores only; cartel members are not identified.
