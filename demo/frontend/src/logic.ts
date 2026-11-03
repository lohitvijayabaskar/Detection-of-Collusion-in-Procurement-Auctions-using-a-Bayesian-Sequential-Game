import type { ScoreResult, Scores } from "./types";

export const OURS = ["full_gbm", "previous", "stat_auc", "rl_screens"];

/** Scores to show after `t` tenders: the final ones at the end, else the latest checkpoint at or before t. */
export function currentScores(result: ScoreResult, t: number, n: number): { scores: Scores | null; at: number } {
  if (t >= n) return { scores: result.final, at: n };
  let best: { tenders: number; scores: Scores } | null = null;
  for (const c of result.checkpoints) if (c.tenders <= t) best = c;
  return best ? { scores: best.scores, at: best.tenders } : { scores: null, at: 0 };
}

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

/** x-axis ticks: tender 1, then every fifth tender up to n. */
export function tickMarks(n: number): number[] {
  return [1, ...Array.from({ length: Math.floor(n / 5) }, (_, i) => (i + 1) * 5)];
}

/** Per-tender suspicion bars (1 = tightest bids in the market); the tightest tenth of tenders (rounded up), judged over all tenders, is flagged. */
export function cvSeries(scores: number[], t: number): { tender: number; v: number; flagged: boolean }[] {
  const sorted = [...scores].sort((a, b) => a - b);
  const cut = sorted[sorted.length - Math.ceil(sorted.length / 10)];
  return scores.slice(0, Math.min(t, scores.length)).map((v, i) => ({ tender: i + 1, v: 1 + v, flagged: v >= cut }));
}

export type BannerState = "evaded" | "caught" | "honest_quiet" | "false_alarm";

export function bannerState(collusive: boolean, caughtOurs: number): BannerState {
  if (collusive) return caughtOurs === 0 ? "evaded" : "caught";
  return caughtOurs === 0 ? "honest_quiet" : "false_alarm";
}
