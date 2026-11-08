"""The upgrade app: every route of the demo backend, plus the arms-race results.

    uvicorn aamas_upgrade.backend.app:app --port 8000     # from the repo root

It reuses demo.backend.app (same routes, same detectors) and serves aamas_upgrade/frontend/dist if built.
"""

import json
import os
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
os.environ.setdefault(
    "DEMO_DIST", str(HERE.parent / "frontend" / "dist")
)  # before the demo app is imported

from fastapi import HTTPException  # noqa: E402

from demo.backend.app import app  # noqa: E402

RESULTS = HERE.parent / "results"


@app.get("/api/armsrace")
def arms_race():
    """The recorded arms race between the learning cartel and the retraining regulator."""
    path = RESULTS / "arms_race.json"
    if not path.exists():
        raise HTTPException(status_code=404, detail="arms_race.json has not been generated")
    return json.loads(path.read_text(encoding="utf-8"))


# ---- "Beat the agent": the visitor sets a cartel's two knobs and is scored on fresh markets ----

from pydantic import BaseModel, Field  # noqa: E402

from demo.backend import agent as agent_mod  # noqa: E402
from demo.backend import service  # noqa: E402

CHALLENGE_SEED0 = 8000  # fixed fresh markets, so every visitor faces the same ones
CHALLENGE_MARKETS = 6


class ChallengeBody(BaseModel):
    inflation: float = Field(
        ..., ge=0.0, le=0.5, description="largest inflation of the designated winner"
    )
    gap: float = Field(
        ..., ge=0.0, le=0.5, description="largest gap of the cover bids above the winner"
    )


def run_challenge(
    inflation: float, gap: float, markets: int = CHALLENGE_MARKETS, seed0: int = CHALLENGE_SEED0
) -> dict:
    """Play the visitor's cartel on `markets` fresh markets against our four detectors."""
    store = service.get_store()
    arm = agent_mod.Arm(inflation, gap)
    results = []
    for k in range(markets):
        params = arm.params(seed0 + k)
        market = service.simulate(service.SimRequest(**params))
        res = service.score(
            {"bids": market["bids"], "estimate": market["estimate"], "seed": params["seed"]},
            store,
            checkpoints=False,
        )
        alarmed = [d for d in service.OURS if res["final"][d]["alarm"]]
        results.append({"seed": params["seed"], "evaded": not alarmed, "alarmed": alarmed})
    evaded = sum(r["evaded"] for r in results)
    return {
        "inflation": inflation,
        "gap": gap,
        "markets": markets,
        "evaded": evaded,
        "evasion_rate": evaded / markets,
        "overcharge_if_undetected": arm.overcharge,
        "score": arm.overcharge * evaded / markets,
        "results": results,
    }


@app.post("/api/challenge")
def challenge(body: ChallengeBody):
    out = run_challenge(body.inflation, body.gap)
    policy = RESULTS.parent.parent / "demo" / "backend" / "agent_policy.json"
    if policy.exists():
        held = json.loads(policy.read_text(encoding="utf-8"))["heldout"]
        out["reference"] = {
            "default_cartel": {
                "evasion_rate": held["default_cartel"]["evasion_rate"],
                "score": held["default_cartel"]["mean_overcharge"],
            },
            "learned_cartel": {
                "evasion_rate": held["learned_cartel"]["evasion_rate"],
                "score": held["learned_cartel"]["mean_overcharge"],
            },
            "n": held["learned_cartel"]["n"],
        }
    return out


# ---- "Why did it alarm?": occlusion explanations of each of our four detectors ----

from aamas_upgrade import explain as explain_mod  # noqa: E402
from bidrig.datasets import load_table  # noqa: E402
from demo.backend.app import ScoreBody  # noqa: E402

_REFERENCE = None


def honest_reference():
    """Median of every feature over the honest calibration markets (seed 0), cached."""
    global _REFERENCE
    if _REFERENCE is None:
        _REFERENCE = explain_mod.honest_reference(load_table(0, "calib").X)
    return _REFERENCE


def run_explain(payload: dict) -> dict:
    store = service.get_store()
    bids, est, seed = service.parse_market(payload)
    rng = np.random.default_rng([seed, service.DEMO_STREAM, 1])
    row = service._features_row(bids, est, rng)
    ref = honest_reference()
    detectors = {}
    for d in service.OURS:
        e = explain_mod.explain_detector(store.models[d], row, ref)
        e["threshold"] = store.thresholds[d]
        e["alarm"] = e["score"] > e["threshold"]
        detectors[d] = e
    return {"detectors": detectors, "reference_markets": "honest calibration markets, seed 0"}


@app.post("/api/explain")
def explain(body: ScoreBody):
    try:
        return run_explain(body.model_dump())
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e)) from e
