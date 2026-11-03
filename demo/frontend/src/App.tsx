import { useCallback, useEffect, useRef, useState } from "react";

import { getMeta, score, simulate } from "./api";
import About from "./About";
import Controls from "./Controls";
import DetectorPanel from "./DetectorPanel";
import MarketChart from "./MarketChart";
import Scoreboard from "./Scoreboard";
import type { Market, Meta, RunRecord, ScoreResult, SimParams } from "./types";

const DEFAULT: SimParams = {
  mechanism: "cover_bidding",
  n_firms: 12,
  n_tenders: 30,
  cost_spread: null,
  seed: 7,
  cartel_size: null,
  cover: null,
};
const OURS = ["full_gbm", "previous", "stat_auc", "rl_screens"];
const TABS = ["Market", "Play the cartel", "Scoreboard", "About and limits"] as const;
type Tab = (typeof TABS)[number];

export default function App() {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [params, setParams] = useState<SimParams>(DEFAULT);
  const [market, setMarket] = useState<Market | null>(null);
  const [result, setResult] = useState<ScoreResult | null>(null);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [reveal, setReveal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("Market");
  const [history, setHistory] = useState<RunRecord[]>([]);
  const nextId = useRef(1);

  useEffect(() => {
    getMeta().then(setMeta).catch((e: Error) => setError(`Cannot reach the backend: ${e.message}`));
  }, []);

  const run = useCallback(async () => {
    setBusy(true);
    setError("");
    setPlaying(false);
    try {
      const m = await simulate(params);
      const r = await score(m);
      setMarket(m);
      setResult(r);
      setT(m.n_tenders);
      setHistory((h) => [
        {
          id: nextId.current++,
          params,
          collusive: m.truth.collusive,
          members: m.truth.members.length,
          caughtOurs: OURS.filter((d) => r.final[d]?.alarm).length,
          scores: r.final,
        },
        ...h,
      ].slice(0, 12));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [params]);

  useEffect(() => {
    if (!playing || !market) return;
    const id = window.setInterval(() => {
      setT((x) => {
        if (x >= market.n_tenders) {
          setPlaying(false);
          return x;
        }
        return x + 1;
      });
    }, 220);
    return () => window.clearInterval(id);
  }, [playing, market]);

  const play = () => {
    if (!market) return;
    setT(Math.max(1, t >= market.n_tenders ? 1 : t));
    setPlaying(true);
  };

  const last = history[0];
  const banner = last && (
    <div className={`banner ${last.collusive && last.caughtOurs === 0 ? "bad" : "good"}`} role="status">
      {last.collusive ? (
        last.caughtOurs === 0 ? (
          <>The cartel evaded all four of our detectors in run #{last.id}. Try a larger cartel or smaller cover gaps to see what they catch.</>
        ) : (
          <>Our detectors caught this cartel: {last.caughtOurs} of 4 raised an alarm (run #{last.id}).</>
        )
      ) : last.caughtOurs === 0 ? (
        <>Honest market: none of our detectors raised a false alarm (run #{last.id}).</>
      ) : (
        <>Honest market, but {last.caughtOurs} of our detectors raised an alarm: a false alarm (run #{last.id}). The threshold allows 5% of honest markets.</>
      )}
    </div>
  );

  return (
    <>
      <header>
        <h1>Bid-rigging detection testbed</h1>
        <p>Impose a cartel on a simulated procurement market and watch what the detectors can and cannot see. Our detectors are compared with credited published methods, including where they fail.</p>
      </header>
      <div className="layout">
        {meta ? <Controls meta={meta} params={params} busy={busy} onChange={setParams} onRun={run} /> : <section className="card">{error ? <p className="error">{error}</p> : <p className="muted">Connecting...</p>}</section>}
        <main>
          <div className="tabs" role="tablist">
            {TABS.map((x) => (
              <button key={x} role="tab" aria-selected={tab === x} onClick={() => setTab(x)}>{x}</button>
            ))}
          </div>
          {error && meta && <p className="error" role="alert">{error}</p>}
          {tab === "Market" && (
            <section className="card">
              <h2>Run a market</h2>
              {!market || !result || !meta ? (
                <p className="muted">Choose a scheme on the left and press "Run market and score".</p>
              ) : (
                <>
                  {banner}
                  <div className="row" style={{ marginBottom: 6 }}>
                    <button type="button" onClick={play} disabled={playing}>Play tender by tender</button>
                    <button type="button" onClick={() => setPlaying(false)} disabled={!playing}>Pause</button>
                    <label style={{ margin: 0, display: "flex", gap: 6, alignItems: "center" }}>
                      <input type="checkbox" checked={reveal} onChange={(e) => setReveal(e.target.checked)} style={{ width: "auto" }} />
                      Reveal the cartel
                    </label>
                  </div>
                  <label htmlFor="scrub">Tenders shown: {Math.min(t, market.n_tenders)} of {market.n_tenders}</label>
                  <input id="scrub" type="range" min={1} max={market.n_tenders} value={Math.min(Math.max(t, 1), market.n_tenders)} onChange={(e) => { setPlaying(false); setT(Number(e.target.value)); }} />
                  <MarketChart market={market} t={t} reveal={reveal} />
                  {reveal && market.truth.collusive && (
                    <p className="muted">Cartel members: firms {market.truth.members.map((x) => x + 1).join(", ")}. Cartel parameters: {Object.entries(market.truth.parameters).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(", ") || "none shown"}.</p>
                  )}
                  <DetectorPanel detectors={meta.detectors} market={market} result={result} t={t} />
                </>
              )}
            </section>
          )}
          {tab === "Play the cartel" && (
            <section className="card">
              <h2>Play the cartel</h2>
              <p className="muted">Change the cartel size and cover-bid parameters on the left, run again, and see whether the cartel can slip past our four detectors. Each run is logged here.</p>
              {banner}
              {history.length === 0 ? (
                <p className="muted">No runs yet.</p>
              ) : (
                <table>
                  <thead>
                    <tr><th>#</th><th>scheme</th><th className="num">firms</th><th className="num">cartel</th><th className="num">seed</th><th className="num">caught by (of 4)</th><th className="num">full_gbm score</th></tr>
                  </thead>
                  <tbody>
                    {history.map((h) => (
                      <tr key={h.id}>
                        <td>{h.id}</td>
                        <td>{h.params.mechanism}</td>
                        <td className="num">{h.params.n_firms}</td>
                        <td className="num">{h.collusive ? h.members : "none"}</td>
                        <td className="num">{h.params.seed}</td>
                        <td className="num">{h.caughtOurs}</td>
                        <td className="num">{h.scores.full_gbm?.score.toFixed(3)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          )}
          {tab === "Scoreboard" && (
            <section className="card">
              <h2>Scoreboard</h2>
              <Scoreboard />
            </section>
          )}
          {tab === "About and limits" && (
            <section className="card">
              <h2>About and limits</h2>
              <About />
            </section>
          )}
        </main>
      </div>
      <footer>Numbers on the scoreboard are read from the project's logged result files. This testbed uses imposed cartels, not learned behaviour.</footer>
    </>
  );
}
