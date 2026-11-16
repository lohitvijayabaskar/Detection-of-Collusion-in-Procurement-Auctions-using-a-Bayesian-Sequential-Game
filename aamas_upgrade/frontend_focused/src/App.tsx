import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";

import { getAgent, getArmsRace, getDefection, getMeta, getScoreboard, getTour, simulate, streamScores } from "./api";
import AgentScene from "./AgentScene";
import ArmsRace from "./ArmsRace";
import Challenge from "./Challenge";
import Defection from "./Defection";
import Explain from "./Explain";
import Regulate from "./Regulate";
import Bench from "./Bench";
import { buildBeats } from "./choreography";
import { Timeline, Tape, Transport } from "./Dock";
import { AboutBody, DetectorDetail, Drawer, ScoreboardBody, SetupSheet } from "./Drawers";
import Evidence from "./Evidence";
import { friendlyError, withDefaults } from "./logic";
import Stage from "./Stage";
import { currentRun, ghostRun, initialState, reducer, SPEEDS } from "./store";
import Unavailable, { WANTED_LABEL, type Wanted } from "./Unavailable";
import { useLoad, valueOf } from "./useLoad";
import type { Run, SimParams, StreamEvent } from "./types";

export const DEFAULT: SimParams = { mechanism: "cover_bidding", n_firms: 12, n_tenders: 30, cost_spread: null, seed: 7, cartel_size: null, cover: null };
const IDLE_ATTRACT_MS = 45_000;
const IDLE_RESET_MS = 90_000;
const TOUR_PAUSE_MS = 8_000;

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const q = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!q) return;
    const f = () => setReduced(q.matches);
    q.addEventListener("change", f);
    return () => q.removeEventListener("change", f);
  }, []);
  return reduced;
}

export default function App() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [metaL, reloadMeta] = useLoad(getMeta);
  const [scoreL, reloadScore] = useLoad(getScoreboard);
  const [tourL, reloadTour] = useLoad(getTour);
  const [policyL, reloadPolicy] = useLoad(getAgent);
  const [raceL, reloadRace] = useLoad(getArmsRace);
  const [defL, reloadDef] = useLoad(getDefection);
  const meta = valueOf(metaL);
  const scoreboard = valueOf(scoreL);
  const tour = valueOf(tourL);
  const policy = valueOf(policyL);
  const race = valueOf(raceL);
  const defection = valueOf(defL);
  const loads = { tour: tourL, agent: policyL, armsrace: raceL, defection: defL };
  const retries = { tour: reloadTour, agent: reloadPolicy, armsrace: reloadRace, defection: reloadDef };
  const retryAll = () => {
    reloadMeta();
    reloadScore();
    reloadTour();
    reloadPolicy();
    reloadRace();
    reloadDef();
  };
  const [params, setParams] = useState<SimParams>(DEFAULT);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const reduced = usePrefersReducedMotion();
  const booth = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("booth") === "1";
  const nextId = useRef(1);
  const abort = useRef<AbortController | null>(null);
  const elapsedRef = useRef(0);
  const speedRef = useRef(state.speed);
  const lastInput = useRef(Date.now());
  const loopTour = useRef(false);

  const run = currentRun(state);
  const ghost = ghostRun(state);
  const n = run?.market.n_tenders ?? 0;
  const speed = reduced ? 4 : state.speed;

  const startRun = useCallback(async (p: SimParams) => {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setBusy(true);
    setError("");
    let runId: number | null = null; // set once this market exists; an error before that touches no run
    try {
      const market = await simulate(p);
      if (controller.signal.aborted) return;
      const id = nextId.current++;
      runId = id;
      const fresh: Run = { id, params: p, market, screens: null, scores: {}, ms: {}, done: false, error: null };
      elapsedRef.current = 0;
      setElapsed(0);
      dispatch({ type: "runStarted", run: fresh });
      setBusy(false);
      const onEvent = (e: StreamEvent) => {
        if (e.type === "screens") dispatch({ type: "screens", runId: id, screens: { screens: e.screens, cv_rank: e.cv_rank } });
        else if (e.type === "checkpoint") dispatch({ type: "checkpoint", runId: id, tenders: e.tenders, scores: e.scores, ms: e.ms });
        else if (e.type === "done") dispatch({ type: "streamDone", runId: id });
        else dispatch({ type: "streamError", runId: id, detail: e.detail });
      };
      await streamScores(market, onEvent, controller.signal);
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      const msg = friendlyError((e as Error).message);
      setBusy(false);
      if (runId !== null) dispatch({ type: "streamError", runId, detail: msg });
      else setError(msg);
    }
  }, []);

  const effectiveBeats = useMemo(
    () => (run && state.playhead < n ? buildBeats(run.market.bids[state.playhead], run.market.estimate[state.playhead], run.market.winners[state.playhead], speed) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [run?.id, state.playhead, speed, n],
  );
  const animating = !!effectiveBeats && (state.playing || elapsed > 0);

  // the playback clock: one tender at a time
  useEffect(() => {
    if (!state.playing || !effectiveBeats) return;
    if (speedRef.current !== speed) {
      elapsedRef.current = (elapsedRef.current * speedRef.current) / speed;
      speedRef.current = speed;
    }
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      elapsedRef.current += now - last;
      last = now;
      if (elapsedRef.current >= effectiveBeats.duration) {
        elapsedRef.current = 0;
        setElapsed(0);
        dispatch({ type: "tenderCompleted" });
        return;
      }
      setElapsed(elapsedRef.current);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [state.playing, effectiveBeats, speed]);

  const stepTo = (value: number) => {
    elapsedRef.current = 0;
    setElapsed(0);
    dispatch({ type: "setPlayhead", value });
  };
  const step = (delta: number) => {
    if (delta > 0 && run && state.playhead < n) {
      elapsedRef.current = 0;
      setElapsed(0);
      dispatch({ type: "tenderCompleted" });
      dispatch({ type: "pause" });
    } else if (delta < 0) stepTo(state.playhead - 1);
  };
  const play = () => {
    if (state.playhead >= n) stepTo(0);
    dispatch({ type: "play" });
  };

  // tour
  const runStory = useCallback(
    (index: number) => {
      if (!tour) return;
      const story = tour.stories[((index % tour.stories.length) + tour.stories.length) % tour.stories.length];
      dispatch({ type: "tour", index: ((index % tour.stories.length) + tour.stories.length) % tour.stories.length });
      dispatch({ type: "drawer", drawer: null });
      dispatch({ type: "setSpeed", value: 2 });
      const params = withDefaults(story.params);
      setParams(params);
      void startRun(params);
    },
    [tour, startRun],
  );
  const wanted = state.drawer?.kind === "unavailable" ? state.drawer.what : null;
  useEffect(() => {
    if (!wanted) return;
    const ready = { tour, agent: policy, armsrace: race, defection }[wanted];
    if (!ready) return;
    if (wanted === "tour") runStory(0);
    else dispatch({ type: "drawer", drawer: { kind: wanted } });
  }, [wanted, tour, policy, race, defection, runStory]);
  const openScene = (what: Wanted) => dispatch({ type: "drawer", drawer: { kind: "unavailable", what } });
  const story = tour && state.tourIndex !== null ? tour.stories[state.tourIndex] : null;
  const storyDone = !!run && state.playhead >= n && !state.playing && run.done;

  // booth mode: attract loop after idle, full reset after longer idle
  useEffect(() => {
    if (!booth) return;
    const bump = () => {
      lastInput.current = Date.now();
      if (loopTour.current) loopTour.current = false;
    };
    const events = ["pointerdown", "keydown", "wheel", "touchstart"];
    events.forEach((e) => window.addEventListener(e, bump));
    const id = window.setInterval(() => {
      const idle = Date.now() - lastInput.current;
      if (idle > IDLE_RESET_MS && !loopTour.current && state.tourIndex === null && run) window.location.reload();
      else if (idle > IDLE_ATTRACT_MS && state.tourIndex === null && tour) {
        loopTour.current = true;
        runStory(0);
      }
    }, 1000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, bump));
      window.clearInterval(id);
    };
  }, [booth, tour, run, state.tourIndex, runStory]);
  useEffect(() => {
    if (!loopTour.current || !storyDone || state.tourIndex === null) return;
    const id = window.setTimeout(() => runStory(state.tourIndex! + 1), TOUR_PAUSE_MS);
    return () => window.clearTimeout(id);
  }, [storyDone, state.tourIndex, runStory]);

  // keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (["INPUT", "SELECT", "TEXTAREA"].includes(el.tagName) && e.key !== "Escape") return;
      if (e.key === "Escape") {
        if (state.drawer) dispatch({ type: "drawer", drawer: null });
        else if (state.tourIndex !== null) dispatch({ type: "tour", index: null });
      } else if (!run) return;
      else if (e.key === " " && el.tagName !== "BUTTON") {
        e.preventDefault();
        if (state.playing) dispatch({ type: "pause" });
        else play();
      } else if (e.key === "ArrowRight") step(1);
      else if (e.key === "ArrowLeft") step(-1);
      else if (["1", "2", "3", "4"].includes(e.key)) dispatch({ type: "setSpeed", value: SPEEDS[Number(e.key) - 1] });
      else if (e.key === "r" || e.key === "R") dispatch({ type: "toggleLens" });
      else if (e.key === "f" || e.key === "F") void document.documentElement.requestFullscreen?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const shownT = animating && effectiveBeats && elapsed >= effectiveBeats.evalAt ? state.playhead + 1 : state.playhead;
  const tapeTo = animating && effectiveBeats && elapsed >= effectiveBeats.winnerAt ? state.playhead + 1 : state.playhead;
  const evidenceIndex = animating && effectiveBeats ? (elapsed >= effectiveBeats.evidenceAt ? state.playhead : state.playhead > 0 ? state.playhead - 1 : null) : state.playhead > 0 ? state.playhead - 1 : null;
  const evidenceProgress = animating && effectiveBeats && elapsed >= effectiveBeats.evidenceAt ? Math.min((elapsed - effectiveBeats.evidenceAt) / Math.max(effectiveBeats.evalAt - effectiveBeats.evidenceAt, 1), 1) : 1;
  // the two slow scenes stay mounted once opened, so closing the panel never throws away a running request or its answer
  const seen = useRef<Set<string>>(new Set());
  const openKind = state.drawer?.kind;
  if (openKind === "challenge" || openKind === "regulate") seen.current.add(openKind);
  const openDetector = (name: string) => dispatch({ type: "drawer", drawer: { kind: "detector", name } });

  return (
    <div className={`desk ${booth ? "booth" : ""}`}>
      <header className="masthead">
        <h1>
          The Auction Desk
          <small>sealed bids in, detectors out: a bid-rigging testbed</small>
        </h1>
        <span className="runtag" aria-live="off">{run ? `run #${run.id} - ${run.params.mechanism.replace("_", " ")} - seed ${run.params.seed}` : "no run yet"}</span>
        <span className="grow" />
        <button type="button" className="tab-btn" onClick={() => dispatch({ type: "drawer", drawer: { kind: "setup" } })}>Set up and play the cartel</button>
        <button type="button" className="tab-btn" onClick={() => (tour ? runStory(0) : openScene("tour"))}>Guided tour</button>
        <button type="button" className="tab-btn" onClick={() => (policy ? dispatch({ type: "drawer", drawer: { kind: "agent" } }) : openScene("agent"))}>The cartel learns</button>
        <button type="button" className="tab-btn" onClick={() => dispatch({ type: "drawer", drawer: { kind: "challenge" } })}>Beat the agent</button>
        <button type="button" className="tab-btn" onClick={() => (race ? dispatch({ type: "drawer", drawer: { kind: "armsrace" } }) : openScene("armsrace"))}>The arms race</button>
        <button type="button" className="tab-btn" onClick={() => dispatch({ type: "drawer", drawer: { kind: "regulate" } })}>Be the regulator</button>
        <button type="button" className="tab-btn" onClick={() => (defection ? dispatch({ type: "drawer", drawer: { kind: "defection" } }) : openScene("defection"))}>Cartel members decide</button>
        <button type="button" className="tab-btn" onClick={() => dispatch({ type: "drawer", drawer: { kind: "scoreboard" } })}>Scoreboard</button>
        <button type="button" className="tab-btn" onClick={() => dispatch({ type: "drawer", drawer: { kind: "about" } })}>About and limits</button>
      </header>
      <div className="notices">
        {metaL.status === "failed" && (
          <div className="error" role="alert">
            {friendlyError(`Cannot reach the backend: ${metaL.error}`)}
            <button type="button" onClick={retryAll}>Retry</button>
          </div>
        )}
        {error && (
          <div className="error" role="alert">
            {error}
            <button type="button" onClick={() => setError("")}>Dismiss</button>
          </div>
        )}
      {story && (
        <section className="tourbar" aria-label="Guided tour">
          <div>
            <div className="step">{`tour ${state.tourIndex! + 1} of ${tour!.stories.length}`}</div>
            <h3>{story.title}</h3>
          </div>
          <div>
            <p>{story.caption}</p>
            <div className="rec">
              {storyDone ? `recorded outcome: ${story.recorded.outcome}; alarmed at the end: ${story.recorded.alarmed_ours.length ? story.recorded.alarmed_ours.join(", ") : "none of our four"}` : "playing at 2x..."}
            </div>
          </div>
          <div className="row2">
            <button type="button" className="btn" onClick={() => runStory(state.tourIndex! - 1)}>Back</button>
            <button type="button" className="btn primary" onClick={() => runStory(state.tourIndex! + 1)}>Next story</button>
            <button type="button" className="btn" onClick={() => { loopTour.current = false; dispatch({ type: "tour", index: null }); }}>End tour</button>
          </div>
        </section>
      )}

      </div>
      <main className="floor">
        <div className="stage-wrap">
          {run ? (
            <Stage run={run} playhead={state.playhead} elapsed={elapsed} beats={animating ? effectiveBeats : null} lens={state.lens} pinnedFirm={state.pinnedFirm} reduced={reduced} onPinFirm={(f) => dispatch({ type: "pinFirm", firm: f })} />
          ) : (
            <div className="empty">
              <h2>No tender is open.</h2>
              <p>Firms place sealed bids against a public estimate. Open one market and watch each bid arrive, get opened and ranked, and then watch every detector take the tender in and answer.</p>
              <button type="button" className="btn primary" disabled={!meta || busy} onClick={() => void startRun(params)}>
                {busy ? "Opening the tender..." : "Open the first tender"}
              </button>{" "}
              <button type="button" className="btn" disabled={!meta} onClick={() => dispatch({ type: "drawer", drawer: { kind: "setup" } })}>Choose the market</button>
              {!meta && <p className="notice">{metaL.status === "failed" ? "Waiting for the backend: see the message above and press Retry." : "Connecting to the backend..."}</p>}
            </div>
          )}
        </div>
        {run && meta && <Bench run={run} detectors={meta.detectors} t={shownT} ghost={ghost} onOpen={openDetector} />}
        {!run && <aside className="bench" aria-label="Detector bench"><h2>Detector bench</h2><p className="notice">Instruments appear when a market is open.</p></aside>}
      </main>

      <footer className="foot">
        <Transport run={run} playhead={state.playhead} playing={state.playing} speed={state.speed} lens={state.lens} onPlay={play} onPause={() => dispatch({ type: "pause" })} onStep={step} onScrub={stepTo} onSpeed={(s) => dispatch({ type: "setSpeed", value: s })} onLens={() => dispatch({ type: "toggleLens" })} />
        {run && <Evidence run={run} index={evidenceIndex} progress={evidenceProgress} />}
        <Tape run={run} upTo={tapeTo} />
        {run && meta && <Timeline run={run} detectors={meta.detectors} playhead={shownT} onJump={stepTo} />}
      </footer>

      {state.drawer?.kind === "setup" && meta && (
        <Drawer title="Set up the market and play the cartel" onClose={() => dispatch({ type: "drawer", drawer: null })}>
          <SetupSheet
            meta={meta}
            params={params}
            busy={busy}
            runs={state.runs}
            currentId={state.currentId}
            pinned={state.pinnedRuns}
            onChange={setParams}
            onRun={() => {
              dispatch({ type: "tour", index: null });
              void startRun(params);
            }}
            onPin={(id) => dispatch({ type: "pinRun", id })}
          />
        </Drawer>
      )}
      {state.drawer?.kind === "detector" && meta && (
        <Drawer title={state.drawer.name.replace("pub:", "")} onClose={() => dispatch({ type: "drawer", drawer: null })}>
          <DetectorDetail name={state.drawer.name} run={run} scoreboard={scoreboard} credited={state.drawer.name.startsWith("pub:")} />
          {run && !state.drawer.name.startsWith("pub:") && <Explain key={`${run.id}-${state.drawer.name}`} name={state.drawer.name} market={run.market} />}
        </Drawer>
      )}
      {state.drawer?.kind === "agent" && policy && (
        <Drawer title="The cartel learns" onClose={() => dispatch({ type: "drawer", drawer: null })}>
          <AgentScene
            policy={policy}
            onRun={(p) => {
              loopTour.current = false;
              dispatch({ type: "tour", index: null });
              dispatch({ type: "drawer", drawer: null });
              setParams(p);
              void startRun(p);
            }}
          />
        </Drawer>
      )}
      {seen.current.has("regulate") && (
        <Drawer title="Be the regulator" hidden={openKind !== "regulate"} onClose={() => dispatch({ type: "drawer", drawer: null })}>
          <Regulate />
        </Drawer>
      )}
      {seen.current.has("challenge") && (
        <Drawer title="Beat the agent" hidden={openKind !== "challenge"} onClose={() => dispatch({ type: "drawer", drawer: null })}>
          <Challenge />
        </Drawer>
      )}
      {state.drawer?.kind === "unavailable" && (
        <Drawer title={WANTED_LABEL[state.drawer.what]} onClose={() => dispatch({ type: "drawer", drawer: null })}>
          <Unavailable what={state.drawer.what} load={loads[state.drawer.what]} onRetry={retries[state.drawer.what]} />
        </Drawer>
      )}
      {state.drawer?.kind === "defection" && defection && (
        <Drawer title="Cartel members decide" onClose={() => dispatch({ type: "drawer", drawer: null })}>
          <Defection result={defection} />
        </Drawer>
      )}
      {state.drawer?.kind === "armsrace" && race && (
        <Drawer title="The arms race" onClose={() => dispatch({ type: "drawer", drawer: null })}>
          <ArmsRace result={race} />
        </Drawer>
      )}
      {state.drawer?.kind === "scoreboard" && (
        <Drawer title="Scoreboard" onClose={() => dispatch({ type: "drawer", drawer: null })}>
          <ScoreboardBody scoreboard={scoreboard} />
        </Drawer>
      )}
      {state.drawer?.kind === "about" && (
        <Drawer title="About and limits" onClose={() => dispatch({ type: "drawer", drawer: null })}>
          <AboutBody />
        </Drawer>
      )}
    </div>
  );
}
