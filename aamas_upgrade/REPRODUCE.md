# Reproducing the aamas_upgrade results

From the repository root. Python 3.14 and Node 20 or later were used; install with `pip install -r requirements.txt`
and `cd aamas_upgrade/frontend && npm install` (the frontend shares `demo/frontend/node_modules` through a junction
here; on a fresh checkout run `npm install` in `demo/frontend` first). Times are from one Windows laptop.

| Result | Command | Time | Output |
|---|---|---|---|
| Learning cartel agent (IMP-9) | `python scripts/tools/train_cartel_agent.py` | minutes | `demo/backend/agent_policy.json` |
| Arms race, first run (IMP-10) | `python aamas_upgrade/run_arms_race.py --rounds 6 --pulls 250 --heldout 60` | about 13 min | `aamas_upgrade/results/arms_race.json` |
| Arms race repeats, 5 seeds on 5x5 and 3 on 8x8 (IMP-11) | `bash aamas_upgrade/run_repeats.sh` | about 2.5 h | `aamas_upgrade/results/repeats/`, `arms_race_repeats.json` |
| Buyer's side (IMP-12) | `python aamas_upgrade/run_buyer.py` | about 3 min | `aamas_upgrade/results/buyer_rules.json` |
| Defecting members (IMP-13) | `python aamas_upgrade/run_defection.py --episodes 500 --eval 60 --seeds 3` | about 11.5 min | `aamas_upgrade/results/defection.json` |
| Real tenders menu: pre-score the quick-pick windows | `python aamas_upgrade/run_real_cache.py` (needs the real CSV files; see `paper/licence_and_data.md`) | about 5 min | `aamas_upgrade/cache_real/` (derived, not committed) |
| Be the regulator | start the backend and open the drawer | about 30 s first request | not stored (computed on request) |

Run the apps (the backend serves the three-menu frontend by default; set `AAMAS_FRONTEND=focused` for the four-menu one or `=full` for the earliest with every scene, or use `aamas_upgrade/start.ps1 [-Frontend focused|full]`):

```bash
uvicorn aamas_upgrade.backend.app:app --port 8000      # backend; serves the built frontend
cd aamas_upgrade/frontend_three && npm run build        # build the three-menu frontend once (frontend_focused, frontend for the others)
```

Tests: `python -m pytest -q` (all, about 11 minutes) or `python -m pytest -q aamas_upgrade/tests` (about 1 minute);
`cd aamas_upgrade/frontend_three && npm test` (and `frontend_focused`, `frontend` for the earlier ones).

Seed ranges (all disjoint, tested where noted): challenge 8000-8005; regulator markets 9000-9219; buyer markets 9300-9519;
arms race training 10000+ and held-out 50000+, honest 60000+, shifted by multiples of 100000 per repeat (tested);
defection training 70000+ and evaluation 80000+ (tested). The locked test split of the benchmark is untouched.

Known gaps: `run_buyer.py` was added after the recorded buyer file was written (by the same function, `run_buyer`,
called from a one-off script) and has not itself been run; a fresh-machine run of this file has not been done.
