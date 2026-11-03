import { CartesianGrid, ReferenceArea, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from "recharts";

import type { Market } from "./types";

interface Props {
  market: Market;
  t: number; // tenders revealed so far (1-based count)
  reveal: boolean;
}

interface Pt {
  tender: number;
  ratio: number;
  firm: number;
}

export default function MarketChart({ market, t, reveal }: Props) {
  const members = new Set(market.truth.members);
  const normal: Pt[] = [];
  const cartel: Pt[] = [];
  const winning: Pt[] = [];
  for (let i = 0; i < Math.min(t, market.n_tenders); i++) {
    for (let j = 0; j < market.n_firms; j++) {
      const b = market.bids[i][j];
      if (b === null) continue;
      const pt = { tender: i + 1, ratio: b / market.estimate[i], firm: j };
      if (reveal && members.has(j)) cartel.push(pt);
      else normal.push(pt);
      if (market.winners[i] === j) winning.push(pt);
    }
  }
  const ticks = [1, ...Array.from({ length: Math.floor(market.n_tenders / 5) }, (_, i) => (i + 1) * 5)];
  const bands: { from: number; to: number }[] = [];
  if (reveal) {
    market.truth.active.forEach((a, i) => {
      if (!a || i >= t) return;
      const last = bands[bands.length - 1];
      if (last && last.to === i + 0.5) last.to = i + 1.5;
      else bands.push({ from: i + 0.5, to: i + 1.5 });
    });
  }
  return (
    <div>
      <div className="legend" aria-hidden="true">
        <span><i className="dot" style={{ background: "var(--gray)" }} />bid</span>
        {reveal && <span><i className="dot" style={{ background: "var(--orange)" }} />cartel member bid</span>}
        <span><i className="dot" style={{ background: "transparent", border: "2px solid var(--ink)" }} />winning bid</span>
        {reveal && <span><i className="dot" style={{ background: "var(--orange)", opacity: 0.25 }} />tender where the cartel acted</span>}
      </div>
      <div role="img" aria-label={`Bids relative to the public estimate over ${t} tenders`} style={{ height: 330 }}>
        <ResponsiveContainer>
          <ScatterChart margin={{ top: 8, right: 16, bottom: 18, left: 0 }}>
            <CartesianGrid stroke="var(--line)" />
            {bands.map((b) => (
              <ReferenceArea key={b.from} x1={b.from} x2={b.to} fill="var(--orange)" fillOpacity={0.12} />
            ))}
            <XAxis type="number" dataKey="tender" domain={[0.5, market.n_tenders + 0.5]} ticks={ticks} allowDecimals={false} name="tender" label={{ value: "tender", position: "insideBottom", offset: -8, fill: "var(--ink2)", fontSize: 12 }} tick={{ fill: "var(--ink2)", fontSize: 11 }} />
            <YAxis type="number" dataKey="ratio" domain={["auto", "auto"]} name="bid / estimate" tickFormatter={(v: number) => v.toFixed(2)} tick={{ fill: "var(--ink2)", fontSize: 11 }} label={{ value: "bid / public estimate", angle: -90, position: "insideLeft", fill: "var(--ink2)", fontSize: 12 }} />
            <Tooltip cursor={{ strokeDasharray: "3 3" }} formatter={(v: number, n: string) => (n === "bid / estimate" ? v.toFixed(3) : v)} />
            <Scatter name="bids" data={normal} fill="var(--gray)" fillOpacity={0.7} isAnimationActive={false} />
            {reveal && <Scatter name="cartel" data={cartel} fill="var(--orange)" isAnimationActive={false} />}
            <Scatter name="winning" data={winning} fill="none" stroke="var(--ink)" strokeWidth={1.6} shape="circle" isAnimationActive={false} />
            {t < market.n_tenders && <ReferenceLine x={t + 0.5} stroke="var(--blue)" strokeDasharray="4 4" />}
          </ScatterChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
