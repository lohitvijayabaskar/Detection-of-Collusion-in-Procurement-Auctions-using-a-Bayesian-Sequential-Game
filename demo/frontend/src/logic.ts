import type { Run, Scores, SimParams } from "./types";

export const OURS = ["full_gbm", "previous", "stat_auc", "rl_screens"];

/** Runs of consecutive tenders where the cartel acted, as x-ranges on the half-integer grid, up to tender t. */
export function activeBands(active: boolean[], t: number): { from: number; to: number }[] {
  const bands: { from: number; to: number }[] = [];
  active.forEach((a, i) => {
    if (!a || i >= t) return;
    const last = bands[bands.length - 1];
    if (last && last.to === i + 0.5) last.to = i + 1.5;
    else bands.push({ from: i + 0.5, to: i + 1.5 });
  });
  return bands;
}

export type BannerState = "evaded" | "caught" | "honest_quiet" | "false_alarm";

export function bannerState(collusive: boolean, caughtOurs: number): BannerState {
  if (collusive) return caughtOurs === 0 ? "evaded" : "caught";
  return caughtOurs === 0 ? "honest_quiet" : "false_alarm";
}

export interface TapeLine {
  tender: number;
  kind: "tender" | "alarm" | "clear";
  text: string;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** The tape for tenders 1..upTo: one line per tender, plus a line when one of our detectors changes its mind. */
export function tapeLines(run: Run, upTo: number): TapeLine[] {
  const m = run.market;
  const lines: TapeLine[] = [];
  let prev: Scores | null = null;
  for (let i = 0; i < Math.min(upTo, m.n_tenders); i++) {
    const row = m.bids[i];
    const present = row.map((b, j) => ({ j, r: b === null ? null : b / m.estimate[i] })).filter((x) => x.r !== null) as { j: number; r: number }[];
    const low = present.reduce((a, b) => (b.r < a.r ? b : a), present[0]);
    const w = m.winners[i];
    lines.push({
      tender: i + 1,
      kind: "tender",
      text: `T${pad(i + 1)}  estimate ${m.estimate[i].toFixed(1)}  ${present.length} bids  low F${low ? low.j + 1 : "-"} ${low ? low.r.toFixed(3) : ""}  winner F${w + 1}`,
    });
    const sc = run.scores[i + 1];
    if (sc) {
      for (const d of OURS) {
        const now = sc[d]?.alarm;
        const before = prev?.[d]?.alarm ?? false;
        if (now && !before) lines.push({ tender: i + 1, kind: "alarm", text: `      ALARM  ${d}  ${sc[d].score.toFixed(3)} over ${sc[d].threshold.toFixed(3)}` });
        if (!now && before) lines.push({ tender: i + 1, kind: "clear", text: `      clear  ${d}  ${sc[d].score.toFixed(3)} under ${sc[d].threshold.toFixed(3)}` });
      }
      prev = sc;
    }
  }
  return lines;
}

/** First tender at which any of our four detectors alarmed (null if none). */
export function firstAlarm(run: Run): number | null {
  const ts = Object.keys(run.scores).map(Number).sort((a, b) => a - b);
  for (const t of ts) if (OURS.some((d) => run.scores[t][d]?.alarm)) return t;
  return null;
}

/** Fill the optional simulation parameters a server file may leave out (a tour story, for example) with null. */
export function withDefaults(p: Partial<SimParams> & Pick<SimParams, "mechanism" | "n_firms" | "n_tenders" | "seed">): SimParams {
  return { cost_spread: null, cartel_size: null, cover: null, ...p };
}

/** Mean of the last `window` values at each position (shorter at the start). */
export function runningMean(values: number[], window: number): number[] {
  const out: number[] = [];
  let sum = 0;
  values.forEach((v, i) => {
    sum += v;
    if (i >= window) sum -= values[i - window];
    out.push(sum / Math.min(i + 1, window));
  });
  return out;
}

/** The market the agent scene runs on the desk: a cover-bidding cartel of the policy's size and shape. */
export function cartelRun(policy: { definition: { cartel: { firms: number; tenders: number; size: number } } }, cover: Record<string, number>, seed: number): SimParams {
  const c = policy.definition.cartel;
  return { mechanism: "cover_bidding", n_firms: c.firms, n_tenders: c.tenders, cost_spread: null, seed, cartel_size: c.size, cover };
}
