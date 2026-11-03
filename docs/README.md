# Docs index

| file | what it holds |
|---|---|
| `experiment_log.md` | Every run with its hypothesis, change, command, outcome and failures (newest at the end) |
| `claims_table.md` | Candidate paper claims, each with its status and the evidence for it |
| `results_summary.md` | Current simulated and real-data results, what was tried, and the limits to state |
| `multi_detector_changes.md` | Guide to the multi-detector benchmark (29 metric combinations): design, results, how to run and test; imported from the remote branch (commits d8578ec, 671a289) |
| `Metric_comparison_report.pdf` | Compiled report of the 29-metric-combination comparison (imported, not regenerated here) |
| `aamas_demo_plan.md` | Plan for the AAMAS 2027 demonstration: call requirements, scenes, architecture, timeline, risks |
| `../demo/README.md` | The interactive demo: how to run the backend, routes, honesty rules |
| `paper_outline.md` | Outline of the workshop / benchmark paper |
| `design/real_data_design.md` | The frozen design of the real-data (tender-level) evaluation |
| `design/frozen_design_previous.md` | Frozen design of the `previous` variant (locked run 2) |
| `design/frozen_design_stat_auc.md` | Frozen design of the `stat_auc` variant (locked run 3) |
| `design/frozen_design_rl_screens.md` | Frozen design of the `rl_screens` variant (locked run 4) |
| `archive/` | Older material kept for the record (the first compiled report, out of date) |
| `figures/` | Paper figures (PNG) with their data tables (`data/`) and an index (`README.md`) |

Result files live in `../results/<group>/` (benchmark, locked, literature, real, retraining); raw run output in
`../results/logs/`.

File locations changed on 2026-11-03 (no content changed). Older entries in `experiment_log.md`
name the old paths: `results/<file>` is now `results/<group>/<file>` (validation, variant,
stat_auc_selection and rl_screens_arms files in `benchmark/`; `locked_*` in `locked/`;
`literature_comparison_*` in `literature/`; the multi-detector benchmark results in `multi_detector/`; `real_*`, `window_scaling_*`, `cv_hybrid_*` in `real/`;
`sparse_training_*`, `rule_training_*`, `tender_detector_*` in `retraining/`), the four design
files moved to `docs/design/`, and `scripts/<name>.py` is now `scripts/<group>/<name>.py`.
The current report is the LaTeX source in `../report/` (build notes in `report/README.md`) and the online
report document; neither is regenerated automatically. `archive/bid_rigging_report_v2.pdf` is the older
compiled report from before the literature comparison and the real-data attempts (IMP-1 to IMP-7); it is
kept for the record and is out of date.
