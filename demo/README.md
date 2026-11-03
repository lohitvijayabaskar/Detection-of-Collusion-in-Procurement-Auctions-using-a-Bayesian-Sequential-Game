# Interactive demo (AAMAS 2027 demonstration)

Plan and timeline: `docs/aamas_demo_plan.md`. Stack chosen on 2026-11-03: FastAPI backend, React frontend.

## Status

| part | state |
|---|---|
| Backend (`demo/backend/`) | built and tested (`tests/test_demo_api.py`, 12 tests) |
| Frontend (`demo/frontend/`) | built: React 18 + TypeScript + Vite + Recharts; type-checks, builds, was run end to end in a browser, and has 42 automated tests (`npm test`) |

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

## Run the frontend

```bash
cd demo/frontend
npm install                  # once; about 80 MB in node_modules (gitignored)
npm run dev                  # http://localhost:5173, proxies /api to the backend on port 8000
npm run build                # type-check and build to demo/frontend/dist
npm test                     # 42 tests: vitest + Testing Library (jsdom); the API is mocked, charts are not pixel-checked
```

After `npm run build`, `uvicorn demo.backend.app:app --port 8000` also serves the built app at
`http://localhost:8000/`, so the demo runs from one process with no Node needed on the demo machine.

Scenes built: run a market (tender-by-tender replay, reveal the cartel, detector scores and alarm
timeline, per-tender CV screen), play the cartel (cartel size and cover-bid sliders, a run log and an
evasion banner), scoreboard (simulated macro AUC from `results/`; real tenders opt-in), and about and
limits. Scene 4 (be the regulator) is not built.

Frontend tests cover: the pure logic (`src/logic.ts`: checkpoint choice, cartel bands, axis ticks, CV flagging,
run-banner states), the API client (request shape, error messages), the controls (visibility rules, resets,
clamping), the app flow (run, banners, reveal, scrub, playback with fake timers, errors, run log) and the
scoreboard (real tenders withheld unless the backend enables them). A quick mutation check (breaking the banner
logic and the initial replay position) made 3 tests fail. Not covered: chart rendering, layout and the real
backend together (checked by hand in a browser).

Known issues: `npm audit` reports two issues in the dev-time tooling (esbuild and vite 5 dev server;
fixing needs a breaking vite upgrade); the production bundle is 561 kB (160 kB gzipped).

## Honesty rules

- Published methods and the CV screen are labelled as not ours.
- No raw real bids are ever served; the real scoreboard is opt-in.
- Numbers on the scoreboard are read from `results/`, never typed in.
