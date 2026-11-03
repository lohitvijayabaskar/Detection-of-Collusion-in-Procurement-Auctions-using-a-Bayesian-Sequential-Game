"""Simulation and detector scoring for the demo. No web code here, so it can be tested directly.

A request picks a market (size, mechanism, cartel size, optional cartel parameters, seed); the
simulator builds it, and the detectors score it. Everything is deterministic in the seed and no
global random state is used.
"""

from __future__ import annotations

import copy
import hashlib
from dataclasses import dataclass

import numpy as np

from bidrig.cli import ROOT
from bidrig.collusion import MECHANISMS
from bidrig.datasets import FEATURE_VERSION, load_table
from bidrig.detectors.published_methods import PUBLISHED_DETECTORS
from bidrig.features import TABLE_FEATURES, market_features
from bidrig.metrics import threshold_at_far
from bidrig.models import make_design
from bidrig.retrain import OURS
from bidrig.simulator import MarketSpec, sample_config, simulate_market
from bidrig.tender_screen import cv_screen_scores

FAR = 0.05
DEMO_STREAM = 20270505
MIN_CHECKPOINT = 10
LIMITS = {"n_firms": (6, 30), "n_tenders": (20, 60), "cost_spread": (0.02, 0.30)}
COVER_PARAMS = ("infl_lo", "infl_hi", "gap_lo", "gap_hi")
MODEL_DIR = ROOT / "demo" / "models"
DESIGNS = tuple(OURS) + tuple(PUBLISHED_DETECTORS)


@dataclass
class SimRequest:
    mechanism: str = "rotation"
    n_firms: int = 12
    n_tenders: int = 30
    cost_spread: float | None = None
    seed: int = 0
    cartel_size: int | None = None
    cover: dict | None = None  # optional overrides of infl_lo, infl_hi, gap_lo, gap_hi


def mechanism_catalog() -> list[dict]:
    """Mechanisms the demo offers, with their label and whether detection is in scope."""
    return [
        {"name": name, "collusive": bool(m.label), "in_scope": bool(m.in_scope)}
        for name, m in MECHANISMS.items()
    ]


def _check(req: SimRequest) -> None:
    if req.mechanism not in MECHANISMS:
        raise ValueError(f"unknown mechanism {req.mechanism!r}")
    for key, (lo, hi) in LIMITS.items():
        v = getattr(req, key)
        if v is not None and not lo <= v <= hi:
            raise ValueError(f"{key} must be between {lo} and {hi}")
    if req.cartel_size is not None and not 2 <= req.cartel_size <= req.n_firms:
        raise ValueError("cartel_size must be between 2 and n_firms")
    for key, v in (req.cover or {}).items():
        if key not in COVER_PARAMS:
            raise ValueError(f"unknown cartel parameter {key!r}")
        if not 0.0 <= v <= 1.0:
            raise ValueError(f"{key} must be between 0 and 1")


def simulate(req: SimRequest) -> dict:
    """Build one market and return its public data plus the hidden truth."""
    _check(req)
    spread = ((req.cost_spread, req.cost_spread),) if req.cost_spread is not None else None
    spec = MarketSpec(
        n_firms=((req.n_firms, req.n_firms),), n_tenders=((req.n_tenders, req.n_tenders),)
    )
    if spread:
        spec = spec.with_(cost_spread=spread)
    rng = np.random.default_rng([req.seed, DEMO_STREAM])
    cfg = sample_config(spec, rng)
    mech = MECHANISMS[req.mechanism]
    if req.cartel_size is not None and mech.label:
        mech = copy.copy(mech)
        share = req.cartel_size / req.n_firms
        mech.share_range = (share, share)
    params = mech.sample_params(cfg, rng)
    for key, v in (req.cover or {}).items():
        if key in params:
            params[key] = float(v)
    if "infl_lo" in params and params["infl_hi"] < params["infl_lo"]:
        params["infl_hi"] = params["infl_lo"]
    if "gap_lo" in params and params["gap_hi"] < params["gap_lo"]:
        params["gap_hi"] = params["gap_lo"]
    m = simulate_market(cfg, mech, rng, params)
    return {
        "mechanism": req.mechanism,
        "seed": req.seed,
        "n_firms": cfg.n_firms,
        "n_tenders": cfg.n_tenders,
        "bids": [[None if np.isnan(x) else float(x) for x in row] for row in m.bids],
        "estimate": [float(x) for x in m.estimate],
        "winners": [int(w) for w in m.winners],
        "truth": {
            "collusive": bool(m.label),
            "members": [int(x) for x in m.members],
            "active": [bool(x) for x in m.active],
            "parameters": {k: float(params[k]) for k in COVER_PARAMS if k in params},
        },
    }


def _features_row(bids: np.ndarray, estimate: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    keep = ~np.isnan(bids).all(axis=0)
    f = market_features(bids[:, keep], estimate, rng)
    return np.array([f[c] for c in TABLE_FEATURES], dtype=float)[None, :]


class ModelStore:
    """The fitted detectors and their 5 % false-alarm thresholds."""

    def __init__(self, models: dict, thresholds: dict):
        self.models, self.thresholds = models, thresholds

    @classmethod
    def fit(cls, X, y, X_calib) -> "ModelStore":
        models = {d: make_design(d).fit(X, y) for d in DESIGNS}
        thresholds = {d: float(threshold_at_far(models[d].score(X_calib), FAR)) for d in DESIGNS}
        return cls(models, thresholds)

    def score(self, row: np.ndarray) -> dict:
        out = {}
        for d in DESIGNS:
            s = float(self.models[d].score(row)[0])
            out[d] = {
                "score": s,
                "threshold": self.thresholds[d],
                "alarm": bool(s > self.thresholds[d]),
            }
        return out


def source_hash() -> str:
    h = hashlib.sha256()
    h.update(str(FEATURE_VERSION).encode())
    for p in sorted((ROOT / "bidrig").rglob("*.py")):
        h.update(p.read_bytes())
    return h.hexdigest()[:16]


_STORE: ModelStore | None = None


def get_store(refit: bool = False) -> ModelStore:
    """Load the fitted detectors from ``demo/models`` or fit them once on the tuning split
    (seed 0) and the calib split, then cache them. The cache key is a hash of the package source."""
    global _STORE
    if _STORE is not None and not refit:
        return _STORE
    import joblib

    path = MODEL_DIR / "store.joblib"
    key = source_hash()
    if path.exists() and not refit:
        blob = joblib.load(path)
        if blob.get("key") == key:
            _STORE = blob["store"]
            return _STORE
    tune, calib = load_table(0, "tuning"), load_table(0, "calib")
    _STORE = ModelStore.fit(tune.X, tune.y, calib.X)
    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump({"key": key, "store": _STORE}, path)
    return _STORE


def score(payload: dict, store: ModelStore | None = None, checkpoints: bool = True) -> dict:
    """Score a market given as ``bids`` (T x N with None for no bid) and ``estimate`` (T)."""
    store = store or get_store()
    bids = np.array([[np.nan if x is None else float(x) for x in row] for row in payload["bids"]])
    est = np.array(payload["estimate"], dtype=float)
    if bids.ndim != 2 or bids.shape[0] != len(est):
        raise ValueError("bids must be tenders x firms and match the estimate length")
    n_t, n_f = bids.shape
    if not (LIMITS["n_tenders"][0] <= n_t <= LIMITS["n_tenders"][1]) or not (
        LIMITS["n_firms"][0] <= n_f <= LIMITS["n_firms"][1]
    ):
        raise ValueError("market size outside the demo limits")
    if np.any(bids[~np.isnan(bids)] <= 0) or np.any(est <= 0):
        raise ValueError("bids and estimates must be positive")
    seed = int(payload.get("seed", 0))
    final = store.score(_features_row(bids, est, np.random.default_rng([seed, DEMO_STREAM, 1])))
    out = {
        "final": final,
        "tender_cv_score": [float(x) for x in cv_screen_scores(bids)],
        "checkpoints": [],
    }
    if checkpoints:
        for t in range(MIN_CHECKPOINT, n_t, 5):
            row = _features_row(bids[:t], est[:t], np.random.default_rng([seed, DEMO_STREAM, 1]))
            out["checkpoints"].append({"tenders": t, "scores": store.score(row)})
    return out


def describe_models(store: ModelStore) -> list[dict]:
    return [
        {
            "name": d,
            "ours": d in OURS,
            "credited": d.startswith("pub:"),
            "threshold": store.thresholds[d],
        }
        for d in DESIGNS
    ]
