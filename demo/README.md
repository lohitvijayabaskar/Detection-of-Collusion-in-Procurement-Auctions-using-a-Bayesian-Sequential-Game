# Interactive demo (AAMAS 2027 demonstration)

Plan and timeline: `docs/aamas_demo_plan.md`. Stack chosen on 2026-11-03: FastAPI backend, React frontend.

## Status

| part | state |
|---|---|
| Backend (`demo/backend/`) | built and tested (`tests/test_demo_api.py`, 12 tests) |
| Frontend (`demo/frontend/`) | not started (needs `npm install`, which downloads packages) |

## Run the backend

```bash
pip install -r requirements.txt            # includes fastapi, uvicorn, joblib, httpx
uvicorn demo.backend.app:app --port 8000   # from the repo root
```

The first call that needs the detectors fits them on the cached tuning and calib features (seed 0) and caches
them in `demo/models/store.joblib` (about 14 s once, 3.4 MB; gitignored). The cache key is a hash of the
`bidrig/` source, so changing the package refits. A fresh clone must first build the features:
`python scripts/benchmark/build_features.py --seeds 0 --splits tuning,calib`.

| route | what it does |
|---|---|
| `GET /api/health` | liveness |
| `GET /api/meta` | mechanisms, size limits, cartel parameters, detectors (ours / credited published) |
| `POST /api/simulate` | build a market: mechanism, firms (6-30), tenders (20-60), cost spread, seed, cartel size, cover parameters; returns public data plus the hidden truth |
| `POST /api/score` | every detector's score, threshold and alarm for a market, scores after each 5 tenders (for the replay), and a per-tender CV-screen score |
| `GET /api/scoreboard` | simulated macro AUC from `results/`; the real-tender table is returned only if `DEMO_SHOW_REAL=1` (off until the dataset licence is checked) |

Measured on this machine: scoring one 30-tender market with its checkpoints takes about 1.3 to 1.6 s.

## Honesty rules

- Published methods and the CV screen are labelled as not ours.
- No raw real bids are ever served; the real scoreboard is opt-in.
- Numbers on the scoreboard are read from `results/`, never typed in.
