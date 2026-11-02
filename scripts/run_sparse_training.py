"""IMP-2: detectors fitted on dense plus real-like sparse simulated markets.

python scripts/run_sparse_training.py --stage guard --seeds 0-2
python scripts/run_sparse_training.py --stage real --seeds 0-2     (only if the guard holds)

``base`` fits on the ``tuning`` split; ``pooled`` fits on ``tuning`` plus ``tuning_sparse``.
Stage ``guard`` reports macro leave-one-mechanism-out AUC on the dense and sparse validation
splits and the highest false-alarm rate; stage ``real`` scores the cached real windows
(run_real_market_scoring.py) once and reports tender-level AUC. Never touches the test split.
"""

import argparse
import json

import numpy as np
from _common import RESULTS, parse_seeds
from run_real_market_scoring import DATASETS_USED, tender_window_index, window_features

from bidrig.collusion import IN_SCOPE
from bidrig.datasets import FeatureTable, load_table
from bidrig.metrics import auc, threshold_at_far
from bidrig.models import make_design
from bidrig.realeval import bootstrap_fold

OURS = ("full_gbm", "previous", "stat_auc", "rl_screens")
FAR = 0.05


def pool(a: FeatureTable, b: FeatureTable) -> FeatureTable:
    return FeatureTable(
        *(np.concatenate([getattr(a, k), getattr(b, k)]) for k in a.__dataclass_fields__)
    )


def macro_lomo(design: str, tune: FeatureTable, target: FeatureTable) -> tuple[float, float]:
    """Macro LOMO AUC of ``design`` on ``target`` and the highest honest-set alarm-free score."""
    honest = target.set_name.astype(str)
    is_h = np.array([s.startswith("honest@") for s in honest])
    aucs = []
    for m in IN_SCOPE:
        model = make_design(design).fit(tune.X[tune.mechanism != m], tune.y[tune.mechanism != m])
        s = model.score(target.X)
        aucs.append(auc(s[target.mechanism == m], s[is_h]))
    return float(np.mean(aucs)), float(min(aucs))


def fa_all(design: str, tune: FeatureTable, calib: FeatureTable, target: FeatureTable) -> float:
    model = make_design(design).fit(tune.X, tune.y)
    thr = threshold_at_far(model.score(calib.X), FAR)
    names = target.set_name.astype(str)
    rates = [
        float(np.mean(model.score(target.X)[names == n] > thr))
        for n in sorted(set(names))
        if n.startswith("honest@")
    ]
    return max(rates)


def guard(seeds):
    out = {}
    for seed in seeds:
        t, ts = load_table(seed, "tuning"), load_table(seed, "tuning_sparse")
        c, cs = load_table(seed, "calib"), load_table(seed, "calib_sparse")
        v, vs = load_table(seed, "validation"), load_table(seed, "validation_sparse")
        fits = {"base": (t, c), "pooled": (pool(t, ts), pool(c, cs))}
        for d in OURS:
            for variant, (tune, calib) in fits.items():
                dense = macro_lomo(d, tune, v)
                sparse = macro_lomo(d, tune, vs)
                out.setdefault(d, {}).setdefault(variant, []).append(
                    {
                        "seed": seed,
                        "dense_macro_auc": dense[0],
                        "dense_worst": dense[1],
                        "sparse_macro_auc": sparse[0],
                        "sparse_worst": sparse[1],
                        "dense_max_fa": fa_all(d, tune, calib, v),
                        "sparse_max_fa": fa_all(d, tune, calib, vs),
                    }
                )
                print(seed, d, variant, out[d][variant][-1], flush=True)
    return out


def real(seeds):
    results = {}
    rng = np.random.default_rng(2026)
    feats = {}
    for ds in DATASETS_USED:
        X, starts, lab = window_features(ds, 6)
        feats[ds] = (X, tender_window_index(len(lab), starts), lab)
    for ds in DATASETS_USED:
        X, idx, lab = feats[ds]
        scores, thr = {}, {}
        per_seed = {}
        for d in OURS:
            for variant in ("base", "pooled"):
                aucs = []
                for seed in seeds:
                    t, ts = load_table(seed, "tuning"), load_table(seed, "tuning_sparse")
                    c, cs = load_table(seed, "calib"), load_table(seed, "calib_sparse")
                    tune, calib = (t, c) if variant == "base" else (pool(t, ts), pool(c, cs))
                    model = make_design(d).fit(tune.X, tune.y)
                    s = model.score(X)[idx]
                    aucs.append(auc(s[lab == 1], s[lab == 0]))
                    if seed == seeds[0]:
                        scores[f"{d}|{variant}"] = s
                        thr[f"{d}|{variant}"] = threshold_at_far(model.score(calib.X), FAR)
                per_seed[f"{d}|{variant}"] = aucs
        pairs = [(f"{d}|pooled", f"{d}|base") for d in OURS]
        res = bootstrap_fold(scores, lab, thr, rng, 1000, pairs)
        results[ds] = {"seed_auc": per_seed, "seed0": res}
    return results


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--stage", choices=("guard", "real"), required=True)
    ap.add_argument("--seeds", default="0-2")
    args = ap.parse_args()
    seeds = parse_seeds(args.seeds)
    out = guard(seeds) if args.stage == "guard" else real(seeds)
    (RESULTS / f"sparse_training_{args.stage}.json").write_text(json.dumps(out, indent=1))
    print("done")


if __name__ == "__main__":
    main()
