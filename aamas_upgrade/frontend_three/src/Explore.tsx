import { useCallback, useEffect, useRef, useState } from "react";

import { saved } from "./api";
import "./demo.css";
import { EMPTY, Scene, type View } from "./Demo";
import { detectorTitle, OURS } from "./logic";
import type { Market, Scores, StreamEvent } from "./types";

/**
 * Explore: the auction hall of the guided demo, with the controls in your hands. Pick a scheme and a seed, then play, pause,
 * step or drag through the 30 tenders. Every market is one the backend simulated and scored ahead of time
 * (scripts/tools/export_static_explore.py), so the page needs no server.
 */

interface Entry {
  seed: number;
  ours: number; // share of the scored tenders judged correctly, mean of our four
  pub: Record<string, number>; // the same for each published method we re-implemented
  first_alarm: Record<string, number | null>;
}
interface Scheme {
  mechanism: string;
  label: string;
  blurb: string;
  markets: Entry[];
}
interface Library {
  best_of: number;
  schemes: Scheme[];
}
const EVAL_AT = 0.8; // the detectors' scores for a tender appear at this point of it (as in the guided demo)
const SPEEDS = [0.5, 1, 2, 4];
const TENDER_MS = 1500;
const SHOWN_PUBLISHED = 4; // the best of the published methods; the weaker ones would only crowd the panel

export default function Explore() {
  const [lib, setLib] = useState<Library | null>(null);
  const schemes = lib?.schemes ?? [];
  const [pick, setPick] = useState<{ mechanism: string; seed: number } | null>(null);
  const [market, setMarket] = useState<Market | null>(null);
  const [pos, setPos] = useState(0); // tenders played so far, fractional while one is in progress
  const [playing, setPlaying] = useState(false); // nothing plays until the visitor presses Start
  const [speed, setSpeed] = useState(1);
  const [lens, setLens] = useState(false);
  const [error, setError] = useState("");
  const scoresRef = useRef<Record<number, Scores>>({});

  useEffect(() => {
    saved<Library>("explore/index.json")
      .then((l) => {
        setLib(l);
        const first = l.schemes.find((x) => x.mechanism === "cover_bidding") ?? l.schemes[0];
        setPick({ mechanism: first.mechanism, seed: first.markets[0].seed });
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!pick) return;
    let live = true;
    const k = `${pick.mechanism}-${pick.seed}`;
    Promise.all([saved<Market>(`explore/market_${k}.json`), saved<StreamEvent[]>(`explore/scores_${k}.json`)])
      .then(([m, events]) => {
        if (!live) return;
        const by: Record<number, Scores> = {};
        for (const e of events) if (e.type === "checkpoint") by[e.tenders] = e.scores;
        scoresRef.current = by;
        setMarket(m);
        setPos(0);
        setPlaying(false);
      })
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [pick]);

  const n = market?.n_tenders ?? 0;
  useEffect(() => {
    if (!playing || !market) return;
    let last = performance.now();
    let id = 0;
    const tick = (now: number) => {
      const dt = Math.min(now - last, 100);
      last = now;
      let ended = false;
      setPos((p) => {
        const q = p + (dt / TENDER_MS) * speed;
        if (q >= n) {
          ended = true;
          return n;
        }
        return q;
      });
      if (ended) setPlaying(false);
      else id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, market, speed, n]);

  const step = useCallback(
    (d: number) => {
      setPlaying(false);
      setPos((p) => Math.max(0, Math.min(n, Math.round(p) + d)));
    },
    [n],
  );
  const toggle = useCallback(() => {
    setPlaying((p) => {
      if (!p && pos >= n) setPos(0);
      return !p;
    });
  }, [pos, n]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return;
      if (e.key === " ") {
        e.preventDefault();
        toggle();
      } else if (e.key === "ArrowRight") step(1);
      else if (e.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle, step]);

  const scheme = schemes.find((s) => s.mechanism === pick?.mechanism);
  const k = Math.min(Math.floor(pos), n);
  const phase = k >= n ? 1 : pos - k;
  const shownT = k >= n ? n : phase >= EVAL_AT ? k + 1 : k;
  const view: View = {
    ...EMPTY,
    market,
    k,
    phase,
    shownT,
    lens,
    stage: market ? "playing" : "loading",
    scenes: 0,
    label: scheme ? `${scheme.label}, seed ${pick?.seed}` : "",
    bubble: null, // the scheme's one-line description is in the panel
  };

  // what the detectors have said so far
  const first = OURS.map((d) => {
    for (let t = 10; t <= shownT; t++) if (scoresRef.current[t]?.[d]?.alarm) return { d, t };
    return { d, t: null as number | null };
  });
  const active = market ? market.truth.active.filter(Boolean).length : 0;
  const entry = scheme?.markets.find((m) => m.seed === pick?.seed);
  const bars = entry
    ? [{ name: "Our four detectors (average)", v: entry.ours, ours: true }, ...Object.entries(entry.pub).map(([d, v]) => ({ name: d.replace("pub:", "").replace(/_/g, " "), v, ours: false })).sort((a, b) => b.v - a.v).slice(0, SHOWN_PUBLISHED)]
    : [];

  return (
    <div className="explore">
      <aside className="panel">
        <h1>Explore</h1>
        <p className="lede">Pick a scheme and a market, press Start and watch what our four detectors do.</p>
        {error && <p className="err">{error}</p>}
        <div className="schemes" role="group" aria-label="Scheme">
          {schemes.map((s) => (
            <button key={s.mechanism} type="button" className={s.mechanism === pick?.mechanism ? "on" : ""} onClick={() => setPick({ mechanism: s.mechanism, seed: s.markets[0].seed })}>
              {s.label}
            </button>
          ))}
        </div>
        {scheme && <p className="blurb">{scheme.blurb}</p>}
        <div className="row" role="group" aria-label="Market">
          <span>Market</span>
          {scheme?.markets.map((m, i) => (
            <button key={m.seed} type="button" title={`seed ${m.seed}`} className={m.seed === pick?.seed ? "on" : ""} onClick={() => pick && setPick({ mechanism: pick.mechanism, seed: m.seed })}>
              {i + 1}
            </button>
          ))}
        </div>
        <div className="row">
          <button type="button" onClick={() => step(-1)} aria-label="Back one tender">
            &lsaquo;
          </button>
          <button type="button" className="wide" onClick={toggle}>
            {playing ? "Pause" : pos >= n && n > 0 ? "Replay" : "Play"}
          </button>
          <button type="button" onClick={() => step(1)} aria-label="Forward one tender">
            &rsaquo;
          </button>
        </div>
        <label className="slide">
          Tender {Math.min(k + (k < n ? 1 : 0), n)} of {n}
          <input type="range" min={0} max={n} step={1} value={Math.round(pos)} onChange={(e) => { setPlaying(false); setPos(Number(e.target.value)); }} />
        </label>
        <div className="row" role="group" aria-label="Speed">
          <span>Speed</span>
          {SPEEDS.map((s) => (
            <button key={s} type="button" className={s === speed ? "on" : ""} onClick={() => setSpeed(s)}>
              {s}x
            </button>
          ))}
        </div>
        <label className="check">
          <input type="checkbox" checked={lens} onChange={(e) => setLens(e.target.checked)} /> Show the hidden cartel (the regulator's lens)
        </label>
        <div className="readout">
          <b>So far</b>
          {first.map((f) => (
            <p key={f.d}>
              {detectorTitle(f.d)}: {f.t ? `alarm from tender ${f.t}` : shownT < 10 ? "warming up" : "quiet"}
            </p>
          ))}
          {lens && market && <p className="truth">Truth: collusion active in {active} of {n} tenders.</p>}
        </div>
        {entry && (
          <div className="readout tally">
            <b>Result on this market</b>
            <p className="sub">Tenders 10 to {n} judged correctly, ours against the best {SHOWN_PUBLISHED} of {Object.keys(entry.pub).length} published methods</p>
            {bars.map((b) => (
              <div key={b.name} className={`rbar ${b.ours ? "ours" : ""}`}>
                <span>{b.name}</span>
                <i style={{ width: `${b.v * 100}%` }} />
                <em>{Math.round(b.v * 100)}%</em>
              </div>
            ))}
          </div>
        )}
        <details className="fine">
          <summary>About these markets</summary>
          <div className="more">Simulated markets, scored ahead of time. For each scheme these are the markets, out of {lib?.best_of ?? 100} seeds, on which our four detectors do best, as in the guided demo: they show what the detectors can do, not how often. The published methods are our re-implementations. Space plays or pauses; the arrow keys step.</div>
        </details>
        <p className="links">
          <a href="./">Guided demo (2 minutes)</a> &middot; <a href="?quick=0">Long guided demo</a>
        </p>
      </aside>
      <Scene view={view} scoresRef={scoresRef} ready onStart={() => undefined} />
      {market && !playing && pos === 0 && (
        <div className="startover">
          <button type="button" onClick={toggle}>
            Start
          </button>
        </div>
      )}
    </div>
  );
}
