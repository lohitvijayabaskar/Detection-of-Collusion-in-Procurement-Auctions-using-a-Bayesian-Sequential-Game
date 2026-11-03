import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { getScoreboard } from "./api";
import type { Scoreboard as SB } from "./types";

const OURS = new Set(["full_gbm", "previous", "stat_auc", "rl_screens"]);

export default function Scoreboard() {
  const [sb, setSb] = useState<SB | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    getScoreboard().then(setSb).catch((e: Error) => setErr(e.message));
  }, []);
  if (err) return <p className="error">Could not load the scoreboard: {err}</p>;
  if (!sb) return <p className="muted">Loading...</p>;
  const sim = Object.entries(sb.simulated_macro_auc)
    .map(([name, auc]) => ({ name: name.replace("pub:", ""), auc, ours: OURS.has(name) }))
    .sort((a, b) => b.auc - a.auc);
  const countries = ["brazil", "italy", "japan"];
  const methods = sb.real ? [...new Set(Object.keys(sb.real).map((k) => k.split("|")[0]))] : [];
  return (
    <div>
      <h3>Simulated markets: macro leave-one-mechanism-out AUC (validation, 10 seeds)</h3>
      <div style={{ height: 380 }} role="img" aria-label="Macro AUC of each detector on simulated markets">
        <ResponsiveContainer>
          <BarChart data={sim} layout="vertical" margin={{ top: 4, right: 30, bottom: 4, left: 90 }}>
            <CartesianGrid stroke="var(--line)" horizontal={false} />
            <XAxis type="number" domain={[0.4, 0.9]} tick={{ fill: "var(--ink2)", fontSize: 11 }} />
            <YAxis type="category" dataKey="name" tick={{ fill: "var(--ink)", fontSize: 11 }} width={140} />
            <Tooltip formatter={(v: number) => v.toFixed(3)} />
            <Bar dataKey="auc" isAnimationActive={false} label={{ position: "right", fontSize: 11, fill: "var(--ink2)", formatter: (v: number) => v.toFixed(3) }}>
              {sim.map((d) => (
                <Cell key={d.name} fill={d.ours ? "var(--orange)" : "var(--blue)"} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="legend">
        <span><i className="dot" style={{ background: "var(--orange)" }} />ours</span>
        <span><i className="dot" style={{ background: "var(--blue)" }} />published methods (our re-implementations)</span>
      </div>

      <h3>Real tenders</h3>
      {sb.real ? (
        <table>
          <thead>
            <tr>
              <th>Method</th>
              {countries.map((c) => <th key={c} className="num">{c}</th>)}
            </tr>
          </thead>
          <tbody>
            {methods.map((m) => (
              <tr key={m}>
                <td>{m}</td>
                {countries.map((c) => <td key={c} className="num">{sb.real![`${m}|${c}`]?.toFixed(3) ?? "-"}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="banner">
          Real-tender scores are withheld in this build until the dataset licence has been checked. In the project report the simple published coefficient-of-variation screen beat all of our detectors on the three real datasets.
        </div>
      )}
    </div>
  );
}
