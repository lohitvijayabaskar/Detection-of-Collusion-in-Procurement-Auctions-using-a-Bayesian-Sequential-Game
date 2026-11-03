"""FastAPI app for the demo. Start from the repo root:

    uvicorn demo.backend.app:app --port 8000

Routes: GET /api/health, /api/meta, /api/scoreboard; POST /api/simulate, /api/score. The first
call that needs the detectors loads (or fits and caches) them; set DEMO_SHOW_REAL=1 to include the
real-tender scoreboard once the dataset licence has been checked (it is off by default).
"""

import os
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from bidrig import scoreboard
from demo.backend import service

ROOT = Path(__file__).resolve().parents[2]
DIST = ROOT / "demo" / "frontend" / "dist"

app = FastAPI(title="Bid-rigging detection demo", version="0.1")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class SimulateBody(BaseModel):
    mechanism: str = "rotation"
    n_firms: int = Field(12, ge=6, le=30)
    n_tenders: int = Field(30, ge=20, le=60)
    cost_spread: float | None = Field(None, ge=0.02, le=0.30)
    seed: int = Field(0, ge=0, le=2**31 - 1)
    cartel_size: int | None = Field(None, ge=2, le=30)
    cover: dict[str, float] | None = None


class ScoreBody(BaseModel):
    bids: list[list[float | None]]
    estimate: list[float]
    seed: int = Field(0, ge=0, le=2**31 - 1)
    checkpoints: bool = True


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/meta")
def meta():
    return {
        "mechanisms": service.mechanism_catalog(),
        "limits": service.LIMITS,
        "cover_parameters": list(service.COVER_PARAMS),
        "detectors": [
            {"name": d, "ours": d in service.OURS, "credited": d.startswith("pub:")}
            for d in service.DESIGNS
        ],
        "real_scoreboard_enabled": os.environ.get("DEMO_SHOW_REAL") == "1",
    }


@app.post("/api/simulate")
def simulate(body: SimulateBody):
    try:
        return service.simulate(service.SimRequest(**body.model_dump()))
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e)) from e


@app.post("/api/score")
def score(body: ScoreBody):
    try:
        return service.score(body.model_dump(), checkpoints=body.checkpoints)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e)) from e


@app.get("/api/scoreboard")
def get_scoreboard():
    """Headline numbers read from the logged results; the real-tender table is opt-in."""
    out = {"simulated_macro_auc": scoreboard.sim_macro(), "real": None}
    if os.environ.get("DEMO_SHOW_REAL") == "1":
        out["real"] = {
            f"{method}|{country}": v for (method, country), v in scoreboard.real_values().items()
        }
    return out


if DIST.exists():  # the built React app, served by the same process
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/")
    def index():
        return FileResponse(DIST / "index.html")
