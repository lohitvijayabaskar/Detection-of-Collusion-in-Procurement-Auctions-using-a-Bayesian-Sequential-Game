import json

import pytest
from fastapi.testclient import TestClient

from aamas_upgrade.backend import app as upgrade


def test_the_recorded_study_is_served(tmp_path, monkeypatch):
    f = tmp_path / "defection.json"
    f.write_text(
        json.dumps({"config": {"episodes": 5}, "runs": [], "baselines": {}}), encoding="utf-8"
    )
    monkeypatch.setattr(upgrade, "defection_path", lambda: f)
    r = TestClient(upgrade.app).get("/api/defection")
    assert r.status_code == 200 and r.json()["config"]["episodes"] == 5


def test_a_missing_study_is_a_clear_404(tmp_path, monkeypatch):
    monkeypatch.setattr(upgrade, "defection_path", lambda: tmp_path / "nope.json")
    r = TestClient(upgrade.app).get("/api/defection")
    assert r.status_code == 404 and "not been generated" in r.json()["detail"]


RECORDED = upgrade.RESULTS / "defection.json"


@pytest.mark.skipif(not RECORDED.exists(), reason="study not run yet")
def test_the_recorded_study_is_internally_consistent():
    d = json.loads(RECORDED.read_text(encoding="utf-8"))
    cfg = d["config"]
    assert len(d["runs"]) == len(cfg["sizes"]) * len(cfg["punish"]) * cfg["seeds"]
    assert set(d["baselines"]) == {f"{p}_{s}" for p in ("comply", "honest") for s in cfg["sizes"]}
    for r in d["runs"]:
        assert 0.0 <= r["defection_rate"] <= 1.0 and 0.0 <= r["war_share"] <= 1.0
        assert 0.0 <= r["alarm_rate"] <= 1.0 and r["n"] == cfg["eval"]
        assert r["punish"] > 0 or r["war_share"] == 0.0  # no enforcement, no price war
    for b in d["baselines"].values():
        assert b["defection_rate"] == 0.0 and b["war_share"] == 0.0
