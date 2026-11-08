# CLAUDE.md

Guidance for Claude Code in this repository.

## Project

A benchmark and detector for bid rigging in repeated first-price procurement tenders, built
from scratch (an older reinforcement-learning project was only read for lessons). Cartels are
imposed from a library of mechanisms, not learned. Detectors score whole markets from public
data: bids, bidder identities, per-tender public estimates. Results, failures included, go in
`docs/experiment_log.md`. Claims go in `docs/claims_table.md` only with the numbers that
support them.

## Commands (run everything from the repo root)

```bash
pip install -r requirements.txt
python -m pytest -q                                   # all tests (~2.5 min, includes the golden test)
black . && isort .                                    # formatting (black target py310)
python scripts/benchmark/check_determinism.py         # same seed -> identical features across processes
python scripts/benchmark/build_features.py --seeds 0-9    # cache tuning/calib/validation features (~7 min)
python scripts/benchmark/run_validation.py --tag <tag> --designs full_gbm,dep_gbm --seeds 0-9
python scripts/benchmark/run_variant_validation.py --variant <name> --tag <tag> --seeds 0-9   # variant vs full_gbm
python scripts/benchmark/run_locked_test.py --design <name> --note "<why frozen>"   # LOCKED, once per design
python scripts/tools/make_figures.py                   # regenerate docs/figures from logged results
python scripts/tools/make_report_figures.py            # report/figures from logged results; then check_latex.py, zip_report.py
```

Real data (Japan, Italy, Brazil) lives outside the repo: set `BIDRIG_REAL_DATA` to the folder
with the extracted CSV files (default `data/real`). Long jobs: start in the background, write the
log to `results/logs/`, and check the log is non-empty before relying on it. Scripts are grouped
in `scripts/benchmark|literature|real_data|retraining|tools/`; `scripts/README.md` lists every
one. Results go to `results/<group>/`. No script imports another script: shared logic lives in
the package.

## Architecture

```
bidrig/
  simulator.py      markets: MarketSpec, sample_config, simulate_market
  collusion.py      the eight in-scope mechanisms and the uniform-markup control
  features/         one module per feature group (literature, dependence, participation,
                    change, sequential) + common, groups (column order), extract (market_features)
  datasets.py       splits (tuning, calib, validation, test), per-market rng, feature cache
  detectors/        one registered module per detector family (see below)
  protocol.py       leave-one-mechanism-out folds, 5 % threshold, metrics, bootstrap, criteria
  metrics.py        AUC, threshold, precision@K, bootstrap CIs
  report.py         plain-text tables
  realdata.py       loader for the real bid data (windowing helpers)
  realeval.py       tender-level leave-one-dataset-out evaluation on the real data
  detectors/multi_detector.py  the 29 metric-group combinations (imported from the remote branch)
  scoreboard.py     headline numbers read from the logged result files (report figures and demo)
  tender_screen.py  the published CV screen scored per tender (credited baseline, not our detector)
  realwin.py        sliding-window markets on the real tenders (cached window features)
  retrain.py        pooled retraining helpers: OURS, pool, macro LOMO and false-alarm guard checks
  cli.py            repo paths, results/<group> folders and seed parsing for scripts
  models.py         compatibility layer only (re-exports from detectors; no logic)
```

`demo/` holds the interactive demo: `demo/backend/` (FastAPI: `service.py` simulation and scoring, `app.py`
routes, tested by `tests/test_demo_api.py`), `demo/backend/agent.py` (a learning cartel agent, trained by
`scripts/tools/train_cartel_agent.py`, tested by `tests/test_demo_agent.py`) and `demo/frontend/` (React + Vite;
`npm test` runs its 115 tests, `npm run build` type-checks and builds). See `demo/README.md`.

- Simulator: the estimate is project size times noise; it is drawn before any mechanism
  parameter, so it is identical for honest and collusive markets of the same seed.
- Features: `bidrig.features.FEATURE_GROUPS` and `ALL_FEATURES` define column order; bump
  `FEATURE_VERSION` in `datasets.py` when features or the simulator change.
- Detectors: every detector has `fit(X, y)` and `score(X)` and is built by name with
  `bidrig.detectors.make(name)`. Modules depend only on `detectors/base.py`, `config.py`,
  `priors.py` and `bidrig.features`; no detector module imports another. Families:
  `gbm_groups` (`full_gbm` and ablations), `single_screen`, `tail_fused`, `previous`,
  `stat_auc`, `rl_screens`.

### Adding a detector variant

1. New file `bidrig/detectors/<name>.py` with a class and `@register("<name>")`.
2. Import it in `bidrig/detectors/__init__.py`.
3. Unit tests in `tests/test_<name>.py`; add the name to `DETECTORS` in `tests/test_golden.py` and
   regenerate the reference only with a logged reason.
4. Pre-register the hypothesis in `docs/experiment_log.md`, smoke-test, validate with
   `run_variant_validation.py`, log, then propose the frozen design before any locked run.

## Rules

- Never touch the test split while choosing designs; validation only.
- No global `random`; pass an `rng`. Sort sets before iterating.
- A locked run is made once per frozen design, only after the user approves it.
  `scripts/benchmark/run_locked_test.py` hashes every file under `bidrig/`; code moves change every hash.
  Known gap: a design name that already has a locked run is not refused by name.
- `tests/test_golden.py` guards behaviour: a refactor must not change feature values or
  detector scores. `tests/test_no_identifying_paths.py` keeps user-specific paths out of code.
- Never delete files in `results/` or `docs/`. Ask the user before choosing paper claims, any run
  over about 2 hours, downloading data, or dropping a workstream.
- Commit only with tests passing, black/isort clean, on the work branch.
