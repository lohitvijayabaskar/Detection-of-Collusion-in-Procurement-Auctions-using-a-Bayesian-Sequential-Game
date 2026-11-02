# Results summary: bid-rigging detectors on simulated and real tenders

Every number comes from files in `results/` and the entries in `docs/experiment_log.md`
(experiment ids in brackets). The test split was never used for any choice here.

## What is ours and what is not

- **Ours:** four simulator-trained detectors, `full_gbm`, `previous`, `stat_auc`, `rl_screens`
  (they share feature groups and differ in model and feature selection).
- **Not ours, credited:** the `pub:*` detectors are our re-implementations of published ideas, and
  the **CV screen** (coefficient of variation of a tender's bids, low spread = suspicious) is a
  standard screen from the bid-rigging screening literature. It is kept in the toolkit as a credited
  baseline (`bidrig/tender_screen.py`, IMP-7), not as one of our detectors. The repository also has a
  different screen named `spread`. The dataset paper (García Rodríguez
  et al. 2022, Zenodo 7111547) uses it among its screens. The original source of the screen should
  be checked and cited before the paper is written; I have not verified it at source.
- **Dropped:** `cv_hybrid` (our `stat_auc` plus the CV screen, IMP-5). It beat `stat_auc` but
  not the screen alone, and it lowered simulated accuracy. It is not offered as a variant.

## 1. Simulated benchmark (validation, seeds 0-9) [LIT-1]

| Detector | Macro LOMO AUC [95% CI] | Worst scheme | Highest FA |
|---|---|---|---|
| stat_auc | 0.864 [0.856, 0.871] | 0.673 | 0.085 |
| rl_screens | 0.863 [0.855, 0.871] | 0.672 | 0.078 |
| full_gbm | 0.862 [0.853, 0.871] | 0.668 | 0.073 |
| previous | 0.848 [0.839, 0.855] | 0.647 | 0.075 |
| pub:ml_screens | 0.806 [0.795, 0.816] | 0.562 | 0.089 |
| pub:relative_distance | 0.676 [0.662, 0.691] | 0.544 | 0.199 |
| pub:variance_screen | 0.651 [0.633, 0.670] | 0.525 | 0.102 |
| pub:isolation_forest | 0.622 [0.603, 0.643] | 0.471 | 0.238 |
| pub:mixture_cluster | 0.592 [0.568, 0.616] | 0.506 | 0.055 |
| pub:benford | 0.582 [0.566, 0.597] | 0.496 | 0.087 |
| pub:cobidding_network | 0.508 [0.491, 0.523] | 0.489 | 0.076 |
| pub:bayesian_sequential | 0.494 [0.478, 0.510] | 0.471 | 0.063 |
| pub:randomisation_groups | 0.445 [0.420, 0.471] | 0.228 | 0.077 |

On simulated markets all four of ours lead every published method. No detector reaches 0.85 on
the partial-fringe mechanism.

## 2. Real tenders (tender AUC) [LIT-3, IMP-1 to IMP-6]

| Method | Brazil | Italy | Japan |
|---|---|---|---|
| CV screen alone (credited literature baseline, fixed direction, no real training) | **0.894** | **0.630** | **0.739** |
| pub:variance_screen (window) | 0.897 | 0.620 | 0.683 |
| pub:isolation_forest (window) | 0.867 | 0.522 | 0.732 |
| pub:relative_distance (window) | 0.859 | 0.539 | 0.680 |
| pub:ml_screens (window) | 0.826 | 0.460 | 0.614 |
| Ours, sparse-trained, mean of 3 seeds [IMP-2]: full_gbm | 0.802 | 0.473 | 0.539 |
| rl_screens | 0.803 | 0.451 | 0.551 |
| previous | 0.714 | 0.466 | 0.522 |
| stat_auc | 0.277 | 0.618 | 0.570 |
| Ours, per-tender GBM, trained on simulated per-tender labels [IMP-6] | 0.639 | 0.453 | 0.578 |

For every version of ours, see section 3. Confidence intervals are in the source files; most
differences between our versions lie inside them.

## 3. What was tried to improve ours on real data

| Step | What changed | Outcome |
|---|---|---|
| IMP-1 | Fuse each detector with the variance screen | Matches the screen on real data, costs 0.05-0.08 simulated AUC: rejected |
| IMP-2 | Train on sparse many-firm markets | Simulated accuracy kept; Brazil about +0.1 for three detectors, Italy flat, Japan small |
| IMP-3 | 20-tender scoring windows | No consistent gain |
| IMP-4 | Add Italy-style (average-bid) and Japan-style (price floor) simulated markets | Simulated Italy/Japan AUC +0.11 to +0.20; real Italy worse for all four, Japan worse for three |
| IMP-5 | `cv_hybrid` | Beats stat_auc, below the screen; dropped |
| IMP-6 | Score each tender on its own with a model trained on simulated per-tender labels | Below the screen alone in all three countries (significant) |

## 4. Findings

- Our detectors beat every published method on simulated markets. They do not beat the plain
  CV screen, or the variance and isolation-forest screens, on the three real datasets.
- Four explanations were tested and none fixed it: too few bidders per tender in training, window
  length, missing auction rules, and window-level scoring.
- That points at the remaining gap: simulated cartels differ from the real ones in some way the
  checks did not capture. In the simulator a tender's own bid spread carries little cartel signal
  (IMP-6, tender-level AUC 0.62), while on real tenders it is the strongest single signal.
  This is a hypothesis; it has not been tested directly.

## 5. Limits that must be stated

- No test-split run exists for the later detectors, retrained fits or `pub:*` methods.
- Real-data samples are small (Brazil 101 tenders, Italy 278, Japan 1080); seed-to-seed spread is
  large; later runs used 2-3 seeds.
- The alarm threshold calibrated on simulation does not carry over to the real data: false-alarm
  rates are 0.8-1.0 for most of ours.
- The real labels are the dataset authors' thresholded flags; some may be wrong.
- Earlier real-data results informed which ideas were tried; the real tenders are not an
  untouched final test for anything after run 1.
- The data licence has not been checked, and the dataset is not in the repository.
