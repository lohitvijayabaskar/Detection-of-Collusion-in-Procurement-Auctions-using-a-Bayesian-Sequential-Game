"""Save a library of simulated markets with their detector scores for the Explore page of the hosted demo.

python scripts/tools/export_static_explore.py --shard 0/3     # a third of the schemes (shards can run side by side)
python scripts/tools/export_static_explore.py --index         # after all shards: write the list the page reads

For every scheme the backend offers (honest, the eight collusion schemes and the markup control) this scans seeds 0 to
BEST_OF - 1 with the same search as the guided tour (scripts/tools/make_demo_tour.py), keeps the SHORTLIST seeds on which our
four detectors end up most correct, scores those tender by tender, and saves the KEEP of them on which our detectors do best:
the widest lead over the best published method, then the highest share of scored tenders judged correctly. So these markets are the best cases for our detectors, not typical ones,
and the page says so. For each saved market the share judged correctly is also computed for ours (average of the four) and for
every published method we re-implemented, and is shown next to the market. The files hold what the backend returns.
"""

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(Path(__file__).resolve().parent))

import make_demo_tour as mdt  # noqa: E402
from export_static_demo import OUT, key  # noqa: E402

from demo.backend import service  # noqa: E402

BEST_OF = 100
SHORTLIST = 12
KEEP = 3
SCHEMES = [
    ("honest", "Honest market", "No collusion: every firm bids on its own."),
    ("cover_bidding", "Cover bidding", "One member is the agreed winner; the other members bid just above."),
    ("rotation", "Rotation", "Members take turns winning, in a fixed order."),
    ("price_fixing", "Price fixing", "Members bid an agreed multiple of the buyer's estimate."),
    ("complementary", "Complementary bids", "Losing members bid fixed multiples of the estimate."),
    ("partial_fringe", "Small cartel in a crowd", "Two or three firms cover-bid among honest rivals."),
    ("noisy_defecting", "Cartel with defectors", "Cover bidding where members sometimes undercut each other."),
    ("intermittent", "On-off cartel", "Cover bidding active only in one stretch of tenders."),
    ("bid_suppression", "Bid suppression", "Some members stay out of tenders; the others cover."),
    ("uniform_markup", "Common markup (control)", "Not an agreement we aim to detect: every firm adds a similar markup."),
]
EXPLORE = OUT / "explore"


def plain(o):
    return o.item() if hasattr(o, "item") else list(o)


def put(name: str, obj) -> None:
    (EXPLORE / name).write_text(json.dumps(obj, separators=(",", ":"), default=plain), encoding="utf-8")


def accuracies(events: list[dict], active: list) -> tuple[float, dict]:
    """Share of the scored tenders on which an alarm matches whether collusion is active, for ours (mean of four) and each published method."""
    names = list(events[0]["scores"])
    acc = {d: sum(e["scores"][d]["alarm"] == bool(active[e["tenders"] - 1]) for e in events) / len(events) for d in names}
    ours = sum(acc[d] for d in service.OURS) / len(service.OURS)
    return ours, {d: round(v, 4) for d, v in acc.items() if d.startswith("pub:")}


def do_scheme(mech: str, store) -> None:
    story = {"id": mech, "mechanism": mech, "base": {"n_firms": 12, "n_tenders": 30}}
    scanned = []
    for seed in range(BEST_OF):
        r = mdt.run(story, seed, store)
        scanned.append((mdt.margins(r), seed, r))
        if seed % 20 == 19:
            print(mech, "scanned", seed + 1, flush=True)
    scanned.sort(key=lambda x: (-x[0][0], -x[0][1]))
    cands = []
    for (n_ok, gap), seed, r in scanned[:SHORTLIST]:
        m = r["market"]
        events = [e for e in service.score_stream({"bids": m["bids"], "estimate": m["estimate"], "seed": seed}, store) if e["type"] == "checkpoint"]
        for e in events:
            e.pop("ms", None)
        ours, pub = accuracies(events, m["truth"]["active"])
        first = {d: next((e["tenders"] for e in events if e["scores"][d]["alarm"]), None) for d in service.OURS}
        cands.append({"seed": seed, "ours": round(ours, 4), "pub": pub, "first_alarm": first, "gap": gap, "market": m, "events": events})
        print(mech, "seed", seed, "ours", round(ours, 3), flush=True)
    cands.sort(key=lambda c: (-(c["ours"] - max(c["pub"].values())), -c["ours"], -c["gap"]))  # ahead of the best published method first, then most correct
    kept = cands[:KEEP]
    for c in kept:
        k = key(mech, c["seed"])
        put(f"market_{k}.json", c["market"])
        put(f"scores_{k}.json", c["events"])
    put(f"_scheme_{mech}.json", [{"seed": c["seed"], "ours": c["ours"], "pub": c["pub"], "first_alarm": c["first_alarm"]} for c in kept])


def index() -> None:
    items = []
    for mech, label, blurb in SCHEMES:
        f = EXPLORE / f"_scheme_{mech}.json"
        if f.exists():
            items.append({"mechanism": mech, "label": label, "blurb": blurb, "markets": json.loads(f.read_text(encoding="utf-8"))})
    (EXPLORE / "index.json").write_text(json.dumps({"best_of": BEST_OF, "schemes": items}, indent=1), encoding="utf-8")
    print(len(items), "schemes,", sum(len(i["markets"]) for i in items), "markets")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--shard", default="0/1")
    ap.add_argument("--index", action="store_true")
    ap.add_argument("--only", default="", help="comma-separated schemes to do instead of a shard")
    a = ap.parse_args()
    EXPLORE.mkdir(parents=True, exist_ok=True)
    if a.index:
        index()
    else:
        sh, of = (int(x) for x in a.shard.split("/"))
        store = service.get_store()
        for i, (mech, _, _) in enumerate(SCHEMES):
            if (mech in a.only.split(",") if a.only else i % of == sh) and not (EXPLORE / f"_scheme_{mech}.json").exists():
                do_scheme(mech, store)
