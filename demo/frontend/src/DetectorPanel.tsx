import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import type { DetectorInfo, Market, ScoreResult, Scores } from "./types";

interface Props {
  detectors: DetectorInfo[];
  market: Market;
  result: ScoreResult;
  t: number;
}

const label = (d: DetectorInfo) => (d.credited ? d.name.replace("pub:", "") : d.name);

function currentScores(result: ScoreResult, t: number, n: number): { scores: Scores | null; at: number } {
  if (t >= n) return { scores: result.final, at: n };
  let best: { tenders: number; scores: Scores } | null = null;
  for (const c of result.checkpoints) if (c.tenders <= t) best = c;
  return best ? { scores: best.scores, at: best.tenders } : { scores: null, at: 0 };
}

export default function DetectorPanel({ detectors, market, result, t }: Props) {
  const n = market.n_tenders;
  const { scores, at } = currentScores(result, t, n);
  const ours = detectors.filter((d) => d.ours);
  const published = detectors.filter((d) => !d.ours);
  const columns = [...result.checkpoints.map((c) => ({ tenders: c.tenders, scores: c.scores })), { tenders: n, scores: result.final }];

  const cv = result.tender_cv_score.slice(0, Math.min(t, n));
  const sorted = [...result.tender_cv_score].sort((a, b) => a - b);
  const cut = sorted[Math.floor(0.9 * (sorted.length - 1))];
  const cvData = cv.map((v, i) => ({ tender: i + 1, v: 1 + v, flagged: v >= cut }));

  const row = (d: DetectorInfo) => {
    const s = scores?.[d.name];
    return (
      <tr key={d.name}>
        <td>{label(d)}</td>
        <td className="num">{s ? s.score.toFixed(3) : "-"}</td>
        <td className="num">{s ? s.threshold.toFixed(3) : "-"}</td>
        <td>{s ? <span className={s.alarm ? "chip alarm" : "chip quiet"}>{s.alarm ? "alarm" : "quiet"}</span> : <span className="muted">needs 10 tenders</span>}</td>
      </tr>
    );
  };

  const heatRow = (d: DetectorInfo) => (
    <div key={d.name} style={{ display: "contents" }}>
      <div style={{ fontSize: 11, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={d.name}>
        {label(d)}
      </div>
      {columns.map((c) => {
        const a = c.scores[d.name]?.alarm;
        const live = c.tenders <= (t >= n ? n : t);
        return (
          <div
            key={c.tenders}
            className={`cell ${live ? (a ? "on" : "") : "none"} ${c.tenders === at ? "now" : ""}`}
            title={`${label(d)} after ${c.tenders} tenders: ${a ? "alarm" : "quiet"}`}
          />
        );
      })}
    </div>
  );

  return (
    <div>
      <h3>Scores after {at > 0 ? at : "-"} tenders</h3>
      <table>
        <thead>
          <tr>
            <th>Detector</th>
            <th className="num">score</th>
            <th className="num">alarm threshold</th>
            <th>5% false-alarm rule</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td colSpan={4}><span className="chip ours">ours</span></td>
          </tr>
          {ours.map(row)}
          <tr>
            <td colSpan={4}>
              <span className="chip pub">published methods</span> <span className="muted">our re-implementations, credited to their authors</span>
            </td>
          </tr>
          {published.map(row)}
        </tbody>
      </table>
      <p className="muted">
        Scores are on each method's own scale; the alarm threshold is set so that 5% of honest simulated markets alarm. On real tenders that threshold did not carry over.
      </p>

      <h3>How the alarms evolve as tenders arrive</h3>
      <div className="heat" style={{ gridTemplateColumns: `130px repeat(${columns.length}, 1fr)` }}>
        {[...ours, ...published].map(heatRow)}
        <div />
        {columns.map((c) => (
          <div key={c.tenders} className="muted" style={{ textAlign: "center" }}>{c.tenders}</div>
        ))}
      </div>
      <p className="muted">Columns: tenders seen so far. Red = alarm.</p>

      <h3>Per-tender coefficient-of-variation screen (published screen, not ours)</h3>
      <div style={{ height: 130 }} role="img" aria-label="Per-tender CV screen score; the top tenth is flagged">
        <ResponsiveContainer>
          <BarChart data={cvData} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="var(--line)" vertical={false} />
            <XAxis dataKey="tender" tick={{ fill: "var(--ink2)", fontSize: 10 }} />
            <YAxis tick={{ fill: "var(--ink2)", fontSize: 10 }} tickFormatter={(v: number) => v.toFixed(1)} domain={[0, 1]} />
            <Tooltip formatter={(v: number) => v.toFixed(3)} />
            <Bar dataKey="v" isAnimationActive={false}>
              {cvData.map((d) => (
                <Cell key={d.tender} fill={d.flagged ? "var(--aqua)" : "var(--gray)"} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="muted">Bar height = how unusually close together the bids were in that tender, as a share of the market's tenders (1 = tightest). The top tenth is highlighted.</p>
    </div>
  );
}
