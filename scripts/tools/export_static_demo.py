"""Save everything the guided demo needs as plain files, so it can be hosted on a static site (GitHub Pages).

python scripts/tools/export_static_demo.py    # writes aamas_upgrade/frontend_three/public/static_demo/

The demo plays fixed tour markets: for each story it asks the backend to simulate the market and to score it tender by
tender. Both answers are fixed by the story's seed, so they are saved here once and the static build reads the files
instead of calling the backend. The files hold exactly what the backend returns.
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from fastapi.testclient import TestClient

from aamas_upgrade.backend.app import app

OUT = ROOT / "aamas_upgrade" / "frontend_three" / "public" / "static_demo"


def key(mechanism: str, seed: int) -> str:
    return f"{mechanism}-{seed}"


def sse_events(text: str) -> list[dict]:
    return [json.loads(line[6:]) for block in text.split("\n\n") for line in block.split("\n") if line.startswith("data: ")]


def dump(name: str, obj) -> None:
    (OUT / name).write_text(json.dumps(obj, separators=(",", ":")), encoding="utf-8")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    client = TestClient(app)
    tour = client.get("/api/tour").json()
    dump("tour.json", tour)
    dump("agent.json", client.get("/api/agent").json())
    for story in tour["stories"]:
        p = {"cost_spread": None, "cartel_size": None, "cover": None, **story["params"]}
        market = client.post("/api/simulate", json=p).json()
        resp = client.post("/api/score/stream", json={"bids": market["bids"], "estimate": market["estimate"], "seed": market["seed"]})
        events = [e for e in sse_events(resp.text) if e["type"] == "checkpoint"]
        for e in events:
            e.pop("ms", None)
        k = key(market["mechanism"], market["seed"])
        dump(f"market_{k}.json", market)
        dump(f"scores_{k}.json", events)
        print(story["id"], k, len(events), "checkpoints")


if __name__ == "__main__":
    main()
