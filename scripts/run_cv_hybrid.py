"""IMP-5: the `cv_hybrid` variant (stat_auc fused with the bid-spread screen).

python scripts/run_cv_hybrid.py --stage sim  --seeds 0-2
python scripts/run_cv_hybrid.py --stage real --seeds 0-2

Stage ``sim`` reports the simulated cost (macro LOMO AUC, dense and sparse validation, highest
honest-set false-alarm rate) of the hybrid against ``stat_auc``, both fitted on tuning + sparse
tuning. Stage ``real`` scores each real tender with: the ``stat_auc`` window score, minus the
tender's own CV (fixed sign, checked against the sign fitted on simulated data), and their
equal-weight sum, each part standardised within its dataset. No real label is used except for
the final metrics. Never touches the test split.
"""

import argparse
import json
import warnings

import numpy as np
from _common import RESULTS, parse_seeds
from run_real_market_scoring import DATASETS_USED, tender_window_index, window_features
from run_sparse_training import fa_all, macro_lomo, pool

from bidrig.datasets import load_table
from bidrig.features import tender_screens
from bidrig.metrics import auc
from bidrig.models import make_design
from bidrig.realdata import load
from bidrig.realeval import bootstrap_fold, tender_matrix


def sim(seeds):
    out = {}
    for seed in seeds:
        tune = pool(load_table(seed, "tuning"), load_table(seed, "tuning_sparse"))
        calib = pool(load_table(seed, "calib"), load_table(seed, "calib_sparse"))
        val = {
            "dense": load_table(seed, "validation"),
            "sparse": load_table(seed, "validation_sparse"),
        }
        for d in ("stat_auc", "cv_hybrid"):
            row = {"seed": seed}
            for name, target in val.items():
                row[f"{name}_macro_auc"], row[f"{name}_worst"] = macro_lomo(d, tune, target)
                row[f"{name}_max_fa"] = fa_all(d, tune, calib, target)
            out.setdefault(d, []).append(row)
            print(seed, d, row, flush=True)
    return out


def zscore(v):
    v = np.where(np.isfinite(v), v, np.nanmedian(v))
    return (v - v.mean()) / (v.std() + 1e-12)


def real(seeds):
    tune0 = pool(load_table(seeds[0], "tuning"), load_table(seeds[0], "tuning_sparse"))
    sign = make_design("pub:variance_screen").fit(tune0.X, tune0.y).sign
    assert sign == -1.0, "the simulated fit must call low CV suspicious"
    rng = np.random.default_rng(2026)
    results = {}
    for ds in DATASETS_USED:
        X, starts, lab = window_features(ds, 6)
        idx = tender_window_index(len(lab), starts)
        bids = tender_matrix(load(ds))[0]
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", RuntimeWarning)
            cv = tender_screens(bids)["cv"]
        screen = zscore(sign * cv)
        det_by_seed = []
        for seed in seeds:
            tune = pool(load_table(seed, "tuning"), load_table(seed, "tuning_sparse"))
            det_by_seed.append(zscore(make_design("stat_auc").fit(tune.X, tune.y).score(X)[idx]))
        scores = {
            "stat_auc": det_by_seed[0],
            "screen_cv": screen,
            "cv_hybrid": det_by_seed[0] + screen,
        }
        thr = {k: float(np.quantile(v, 0.95)) for k, v in scores.items()}  # alarm on the top 5 %
        seed_auc = {
            "stat_auc": [float(auc(d[lab == 1], d[lab == 0])) for d in det_by_seed],
            "cv_hybrid": [
                float(auc((d + screen)[lab == 1], (d + screen)[lab == 0])) for d in det_by_seed
            ],
            "screen_cv": [float(auc(screen[lab == 1], screen[lab == 0]))],
        }
        pairs = [("cv_hybrid", "stat_auc"), ("cv_hybrid", "screen_cv")]
        results[ds] = {
            "seed_auc": seed_auc,
            "seed0": bootstrap_fold(scores, lab, thr, rng, 1000, pairs),
        }
        print(ds, {k: round(float(np.mean(v)), 3) for k, v in seed_auc.items()}, flush=True)
    return results


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--stage", choices=("sim", "real"), required=True)
    ap.add_argument("--seeds", default="0-2")
    args = ap.parse_args()
    seeds = parse_seeds(args.seeds)
    out = sim(seeds) if args.stage == "sim" else real(seeds)
    (RESULTS / f"cv_hybrid_{args.stage}.json").write_text(json.dumps(out, indent=1))
    print("done")


if __name__ == "__main__":
    main()
