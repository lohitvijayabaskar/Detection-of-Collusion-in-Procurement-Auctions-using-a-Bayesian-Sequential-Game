# Interactive demo (AAMAS 2027 demonstration)

Plan and timeline: `docs/aamas_demo_plan.md`. Stack chosen on 2026-11-03: FastAPI backend, React frontend.

## Status

| part | state |
|---|---|
| Backend (`demo/backend/`) | built and tested (`tests/test_demo_api.py` 17 tests, `tests/test_demo_tour.py` 3 tests, `tests/test_demo_agent.py` 12 tests) |
| Frontend (`demo/frontend/`) | rebuilt as "the auction desk": React 18 + TypeScript + Vite, no chart library; 115 automated tests (`npm test`); looked at in a browser; milestones M0 to M6 partly met, M7 not done (see `FRONTEND_LOOPCODE_README.md`, log at the end) |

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
| `POST /api/score` | every detector's score, threshold and alarm for a market, scores after each 5 tenders, the seven per-tender screens with the CV rank, and a per-tender CV-screen score |
| `POST /api/score/stream` | server-sent events: a `screens` event, then one `checkpoint` event (scores for tenders 1..t, with server `ms`) per tender from the 10th, then `done`; equals the batch checkpoints |
| `GET /api/agent` | what the adaptive cartel agent learned (`demo/backend/agent_policy.json`, from `scripts/tools/train_cartel_agent.py`) |
| `GET /api/tour` | the guided-tour stories from `demo/backend/tour.json` (generate or verify with `scripts/tools/make_demo_tour.py [--verify]`) |
| `GET /api/scoreboard` | simulated macro AUC from `results/`; the real-tender table is returned only if `DEMO_SHOW_REAL=1` (off until the dataset licence is checked) |

Measured on this machine: scoring one 30-tender market with its checkpoints takes about 1.3 to 1.6 s.

## Run the frontend

```bash
cd demo/frontend
npm install                  # once; about 80 MB in node_modules (gitignored)
npm run dev                  # http://localhost:5173, proxies /api to the backend on port 8000
npm run build                # type-check and build to demo/frontend/dist
npm test                     # 115 tests: vitest + Testing Library (jsdom); the API is mocked, drawing is checked through the DOM, not pixels
```

After `npm run build`, `uvicorn demo.backend.app:app --port 8000` also serves the built app at
`http://localhost:8000/`, so the demo runs from one process with no Node needed on the demo machine.

The screen is one stage, not tabs. Each tender plays as events: the estimate is posted, sealed bids fly
from the firm lanes and open, the lowest bid is ranked and ringed, the tender's own screens update, and every
detector instrument takes the tender in (reading, then a needle on the real score against its alarm line, an
ALARM stamp, or quiet). Also: a tape, an alarm timeline, speeds 0.5x to 4x, scrubbing, the regulator's lens,
hover and pin, detector, scoreboard and about drawers, "the cartel learns" (a learning cartel agent against our detectors, with its recorded held-out results and a button to run it on the desk), play the cartel (re-runs the market over a ghost of the
previous run), a guided tour and booth mode (`?booth=1`). Scene 4 (be the regulator) is not built.

Frontend tests cover: the playback scheduler and the store (pure), the API client including SSE parsing, the
stage geometry and what is drawn at each moment of a tender, the bench states, the transport, tape and timeline,
the drawers and setup sheet, the evidence strip, the error boundary, and the app flow with fake timers (play,
pause, speed, keyboard, tour). A mutation check earlier made tests fail when the banner logic and the initial
replay position were broken. Not covered: pixel appearance, measured frame rate, contrast, reduced motion and
the real backend together (the last was checked by hand in a browser; that is how a crash in the setup sheet
with tour parameters was found).

Known issues: `npm audit` reports two issues in the dev-time tooling (esbuild and vite 5 dev server;
fixing needs a breaking vite upgrade); the production bundle is 184 kB (60 kB gzipped).

## The learning cartel

`demo/backend/agent.py` and `scripts/tools/train_cartel_agent.py`: a cover-bidding cartel learns, with UCB1 over a
grid of settings, how much it can inflate its price without our four detectors alarming. Reward is a stated
proxy (the winner's mean inflation if undetected, else 0); the regulator is frozen. Held-out result recorded in
`agent_policy.json`: default cartel evaded all four detectors in 13.3% of 60 held-out markets (expected overcharge 1.3%); learned cartel (winner inflation up to 25%, cover gap up to 25%) in 68.3% (expected overcharge 12.8%). The scene shows these recorded numbers, the per-setting grid and the learning
curve, and runs either cartel on the desk. Retrain with `python scripts/tools/train_cartel_agent.py` (about 6
minutes, needs the cached features); re-check with `--verify`; log: IMP-9 in `docs/experiment_log.md`.

## Honesty rules

- Published methods and the CV screen are labelled as not ours.
- No raw real bids are ever served; the real scoreboard is opt-in.
- Numbers on the scoreboard are read from `results/`, never typed in.
