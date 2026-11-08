"""Generate (or verify) the guided-tour runs for the demo: demo/backend/tour.json.

python scripts/tools/make_demo_tour.py            # search seeds and write tour.json
python scripts/tools/make_demo_tour.py --verify   # recompute every story and compare with the file

Each story is a fixed market (scheme, size, seed, cartel parameters) whose captions are TRUE
statements about its recorded outcome: the alarms of our four detectors at the end of the market and
the tender where each first fired (from the same prefix scores the stream endpoint sends). The
search only picks a seed whose outcome matches the story; captions never claim more than recorded.
Uses the real fitted detectors, so the cached tuning and calib features must exist.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

import argparse
import json

from demo.backend import service

OUT = Path(__file__).resolve().parents[2] / "demo" / "backend" / "tour.json"
POLICY = Path(__file__).resolve().parents[2] / "demo" / "backend" / "agent_policy.json"
OURS = list(service.OURS)
MAX_SEEDS = 300

STORIES = [
    {
        "id": "honest",
        "title": "An honest market",
        "mechanism": "honest",
        "base": {"n_firms": 12, "n_tenders": 30},
        "want": "quiet",
        "caption": "No cartel here. Twelve firms bid against the estimate and none of our four detectors raises an alarm at the end.",
    },
    {
        "id": "caught",
        "title": "A cartel that gets caught",
        "mechanism": "cover_bidding",
        "base": {"n_firms": 12, "n_tenders": 30, "cartel_size": 5},
        "want": "caught",
        "caption": "Five firms agree on a designated winner and the rest bid just above it. Our four detectors all raise an alarm by the end.",
    },
    {
        "id": "evades",
        "title": "The same scheme, done carefully",
        "mechanism": "cover_bidding",
        "base": {
            "n_firms": 12,
            "n_tenders": 30,
            "cartel_size": 3,
            "cover": {"infl_lo": 0.0, "infl_hi": 0.02, "gap_lo": 0.0, "gap_hi": 0.02},
        },
        "want": "evaded",
        "caption": "A smaller cartel with tiny inflation and tiny cover gaps. At the end none of our four detectors raises an alarm: a careful cartel can slip past.",
    },
    {
        "id": "uniform",
        "title": "Everyone adds the same markup",
        "mechanism": "uniform_markup",
        "base": {"n_firms": 12, "n_tenders": 30},
        "want": "evaded",
        "caption": "Every firm raises its price by the same share. Without cost data this looks like higher costs, so our detectors stay quiet at the end: an identification limit, not a bug.",
    },
]


def learned_story() -> dict | None:
    """A fifth story from the trained cartel agent; its caption quotes the recorded held-out numbers."""
    if not POLICY.exists():
        return None
    pol = json.loads(POLICY.read_text(encoding="utf-8"))
    h = pol["heldout"]
    n = h["learned_cartel"]["n"]
    learned, default = h["learned_cartel"]["evasion_rate"], h["default_cartel"]["evasion_rate"]
    return {
        "id": "learned",
        "title": "The cartel that learned",
        "mechanism": "cover_bidding",
        "base": {"n_firms": 12, "n_tenders": 30, "cartel_size": 4, "cover": pol["best_params"]},
        "want": "evaded",
        "caption": (
            f"After {pol['generated_with']['rounds']} practice markets a learning cartel settled on wide cover bids and a "
            f"winner inflation of up to {round(100 * pol['best_params']['infl_hi'])} %. On {n} fresh markets it evaded all four of "
            f"our detectors in {round(100 * learned)} % of them, against {round(100 * default)} % for the default cartel. "
            "At the end of this market none of our four detectors raises an alarm."
        ),
    }


def outcome(alarmed: list[str], collusive: bool) -> str:
    if not collusive:
        return "quiet" if not alarmed else "false_alarm"
    return "caught" if len(alarmed) == len(OURS) else ("evaded" if not alarmed else "partial")


def run(story: dict, seed: int, store) -> dict:
    params = {"mechanism": story["mechanism"], "seed": seed, **story["base"]}
    market = service.simulate(service.SimRequest(**params))
    res = service.score(
        {"bids": market["bids"], "estimate": market["estimate"], "seed": seed},
        store,
        checkpoints=False,
    )
    alarmed = [d for d in OURS if res["final"][d]["alarm"]]
    return {
        "params": params,
        "collusive": market["truth"]["collusive"],
        "alarmed_ours": alarmed,
        "final": {d: res["final"][d] for d in OURS},
        "market": market,
    }


def first_alarms(market: dict, seed: int, store) -> dict:
    out = {d: None for d in OURS}
    for ev in service.score_stream(
        {"bids": market["bids"], "estimate": market["estimate"], "seed": seed}, store
    ):
        if ev["type"] != "checkpoint":
            continue  # skip the screens and done events
        for d in OURS:
            if out[d] is None and ev["scores"][d]["alarm"]:
                out[d] = ev["tenders"]
    return out


def build() -> dict:
    store = service.get_store()
    stories = []
    extra = learned_story()
    for st in STORIES + ([extra] if extra else []):
        chosen = fallback = None
        for seed in range(MAX_SEEDS):
            r = run(st, seed, store)
            if outcome(r["alarmed_ours"], r["collusive"]) != st["want"]:
                continue
            fa = first_alarms(r["market"], seed, store)
            # "stays quiet" captions should hold at every tender, not only at the end
            if st["want"] in ("quiet", "evaded") and any(v is not None for v in fa.values()):
                fallback = fallback or (seed, r, fa)
                continue
            chosen = (seed, r, fa)
            break
        chosen = chosen or fallback
        if chosen is None:
            raise SystemExit(
                f"no seed below {MAX_SEEDS} gives outcome {st['want']!r} for story {st['id']}"
            )
        seed, r, fa = chosen
        caption = st["caption"]
        flickers = {d: t for d, t in fa.items() if t is not None}
        if st["want"] in ("quiet", "evaded") and flickers:
            note = ", ".join(f"{d} at tender {t}" for d, t in flickers.items())
            caption += f" One caveat from the recording: an alarm fired earlier ({note}) and was gone by the end."
        stories.append(
            {
                "id": st["id"],
                "title": st["title"],
                "caption": caption,
                "params": r["params"],
                "recorded": {
                    "outcome": st["want"],
                    "alarmed_ours": r["alarmed_ours"],
                    "first_alarm_tender": fa,
                    "final": {
                        d: {"score": round(v["score"], 4), "alarm": v["alarm"]}
                        for d, v in r["final"].items()
                    },
                },
            }
        )
        print(
            st["id"],
            "seed",
            seed,
            "->",
            st["want"],
            r["alarmed_ours"],
            "transient:",
            flickers,
            flush=True,
        )
    return {"generated_with": {"source_hash": service.source_hash()}, "stories": stories}


def verify() -> int:
    tour = json.loads(OUT.read_text(encoding="utf-8"))
    store = service.get_store()
    bad = 0
    for st in tour["stories"]:
        p = st["params"]
        market = service.simulate(service.SimRequest(**p))
        res = service.score(
            {"bids": market["bids"], "estimate": market["estimate"], "seed": p["seed"]},
            store,
            checkpoints=False,
        )
        alarmed = [d for d in OURS if res["final"][d]["alarm"]]
        ok = (
            alarmed == st["recorded"]["alarmed_ours"]
            and outcome(alarmed, market["truth"]["collusive"]) == st["recorded"]["outcome"]
        )
        print(("ok   " if ok else "FAIL ") + st["id"], alarmed)
        bad += not ok
    return 1 if bad else 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--verify", action="store_true")
    args = ap.parse_args()
    if args.verify:
        sys.exit(verify())
    OUT.write_text(json.dumps(build(), indent=1), encoding="utf-8")
    print("wrote", OUT)


if __name__ == "__main__":
    main()
