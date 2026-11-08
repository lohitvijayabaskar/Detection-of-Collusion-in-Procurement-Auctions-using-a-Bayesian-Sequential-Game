# Scripts

Run from the repo root, for example `python scripts/benchmark/run_validation.py --tag x`. Each
script puts the repo root on the import path, and the shared helpers (paths, seed parsing,
result folders) live in `bidrig/cli.py`. Reusable logic lives in the package, not in scripts:
real-window scoring in `bidrig/realwin.py`, pooled retraining and guard checks in
`bidrig/retrain.py`. No script imports another script.

Results go to `results/<group>/` (benchmark, locked, literature, real, retraining); run logs go
to `results/logs/`.

## benchmark/ (simulated benchmark and locked runs)

| script | what it does | writes |
|---|---|---|
| `build_features.py` | Generate markets for a split and cache their features (`cache/`, gitignored) | `cache/*.npz` |
| `check_determinism.py` | Check the same seed gives identical features across processes and worker counts | stdout |
| `run_validation.py` | Score named designs and the baselines on the VALIDATION split | `results/benchmark/validation_<tag>.{json,md}` |
| `run_variant_validation.py` | Score one detector variant against a reference (default `full_gbm`) on validation, with paired CIs | `results/benchmark/variant_<tag>.{json,md}` |
| `select_stat_auc.py` | Choose the `stat_auc` configuration on validation (16 configurations) | `results/benchmark/stat_auc_selection_<tag>.{json,md}` |
| `rl_screens_arms.py` | Diagnostic: which screen subset the bandit picks per seed (tuning split only) | `results/benchmark/rl_screens_arms_<tag>.{json,md}` |
| `run_multi_detector_benchmark.py` | Simultaneously benchmark detectors over 29 metric-group combinations on the simulated protocol | `results/multi_detector/multi_detector_benchmark_<tag>.{json,md}` |
| `run_locked_test.py` | LOCKED test run, once per frozen design; refuses a repeated design hash | `results/locked/locked_<n>_<design>.{json,md}`, `results/locked/locked_runs.jsonl` |

## literature/

| script | what it does | writes |
|---|---|---|
| `run_literature_comparison.py` | Our detectors and nine published-method adaptations on validation (LIT-1, IMP-1) | `results/literature/literature_comparison_<tag>.{json,md}` |

## real_data/ (Japan, Italy, Brazil; need `BIDRIG_REAL_DATA`, default `data/real`)

| script | what it does | writes |
|---|---|---|
| `run_real_lodo.py` | The single approved real-data leave-one-dataset-out run | `results/real/real_lodo_<n>.{json,md}`, `results/real/real_runs.jsonl` |
| `run_real_literature.py` | Unsupervised literature detectors on the same protocol (LIT-2) | `results/real/real_literature_<n>.{json,md}` |
| `run_real_market_scoring.py` | All simulator-trained detectors on 30-tender windows (LIT-3) | `results/real/real_market_scoring_1.{json,md}` |
| `run_real_variants.py` | Rank-mapping and screen-fusion variants on the windows (IMP-1) | `results/real/real_variants_1.{json,md}` |
| `run_real_multi_detector_benchmark.py` | The 29 metric combinations on the real tenders, leave-one-dataset-out | `results/multi_detector/real_data_multi_detector_*` |
| `run_cv_screen_baseline.py` | The credited CV-screen baseline on the three datasets (no fitting) (IMP-7) | `results/real/cv_screen_baseline.{json,md}` |
| `run_window_scaling.py` | Shorter scoring windows (IMP-3) | `results/real/window_scaling_<W>.json` |

## retraining/ (IMP-2, IMP-4, IMP-6)

| script | what it does | writes |
|---|---|---|
| `run_sparse_training.py` | Train on dense plus sparse markets; `--stage guard` then `--stage real` | `results/retraining/sparse_training_<stage>.json` |
| `run_rule_training.py` | Add Italy-style and Japan-style simulated markets; stages `build`, `guard`, `real` | `results/retraining/rule_training_<stage>.json` |
| `calibrate_rule_specs.py` | Compare label-free statistics of simulated honest markets with the real tenders | stdout |
| `run_tender_detector.py` | Per-tender detector trained on simulated per-tender labels; `--stage sim` then `--stage real` | `results/retraining/tender_detector_<stage>.json` |

## tools/

| script | what it does | writes |
|---|---|---|
| `make_figures.py` | Regenerate the paper figures from logged result files (no experiment re-run) | `docs/figures/` |
| `make_report_figures.py` | Draw the four newer report figures from logged results and copy the earlier eight | `report/figures/` |
| `check_latex.py` | Static checks of `report/main.tex` (no TeX engine needed) | stdout |
| `make_demo_tour.py` | Generate or verify (`--verify`) the guided-tour runs for the demo from the real detectors | `demo/backend/tour.json` |
| `train_cartel_agent.py` | Train the adaptive cartel agent against our four detectors and evaluate it on held-out markets (`--verify` re-checks) | `demo/backend/agent_policy.json` |
| `zip_report.py` | Package the LaTeX source, figures and build notes | `report/dist/bidrig_report_latex.zip` |

Only `run_locked_test.py` and `run_real_lodo.py` were approved as one-off test-split or
real-data runs. The other real-data scripts were each approved and run once (see
`docs/experiment_log.md`). Never run the locked script while choosing a design.
