import type { DetScore, Market, Meta, Run, Scores, TenderScreens } from "../types";

export const DETECTORS = ["full_gbm", "previous", "stat_auc", "rl_screens", "pub:variance_screen", "pub:benford"];

export const META: Meta = {
  mechanisms: [
    { name: "honest", collusive: false, in_scope: true },
    { name: "cover_bidding", collusive: true, in_scope: true },
    { name: "price_fixing", collusive: true, in_scope: true },
    { name: "uniform_markup", collusive: true, in_scope: false },
  ],
  limits: { n_firms: [6, 30], n_tenders: [20, 60], cost_spread: [0.02, 0.3] },
  cover_parameters: ["infl_lo", "infl_hi", "gap_lo", "gap_hi"],
  detectors: DETECTORS.map((name) => ({ name, ours: !name.startsWith("pub:"), credited: name.startsWith("pub:") })),
  real_scoreboard_enabled: false,
};

export function makeScores(alarms: string[], score = 0.1): Scores {
  const out: Scores = {};
  for (const d of DETECTORS) {
    const s: DetScore = { score: alarms.includes(d) ? 0.9 : score, threshold: 0.5, alarm: alarms.includes(d) };
    out[d] = s;
  }
  return out;
}

export function makeMarket(opts: { collusive: boolean; n?: number; firms?: number } = { collusive: true }): Market {
  const n = opts.n ?? 25;
  const firms = opts.firms ?? 8;
  return {
    mechanism: opts.collusive ? "cover_bidding" : "honest",
    seed: 7,
    n_firms: firms,
    n_tenders: n,
    bids: Array.from({ length: n }, (_, i) => Array.from({ length: firms }, (_, j) => (j === 7 ? null : 100 + i + j))),
    estimate: Array.from({ length: n }, () => 100),
    winners: Array.from({ length: n }, () => 0),
    truth: {
      collusive: opts.collusive,
      members: opts.collusive ? [1, 2, 4] : [],
      active: Array.from({ length: n }, (_, i) => opts.collusive && i % 5 !== 0),
      parameters: opts.collusive ? { infl_lo: 0.05, infl_hi: 0.15 } : {},
    },
  };
}

export function makeScreens(n: number): TenderScreens {
  const cv = Array.from({ length: n }, (_, i) => 0.05 + i * 0.01);
  return {
    screens: { cv, gap: cv.map((v) => v * 2), rd: cv.map((v) => v * 3), skew: cv, kurt: cv, rdalt: cv, spread: cv },
    cv_rank: Array.from({ length: n }, (_, i) => i + 1),
  };
}

/** A run with scores for tenders 10..n; `finalAlarms` alarm at the last tender, `earlyAlarms` before it. */
export function makeRun(
  opts: { id?: number; n?: number; collusive?: boolean; finalAlarms?: string[]; earlyAlarms?: string[]; withScores?: boolean; done?: boolean } = {},
): Run {
  const n = opts.n ?? 25;
  const scores: Record<number, Scores> = {};
  const ms: Record<number, number> = {};
  if (opts.withScores !== false) {
    for (let t = 10; t <= n; t++) {
      scores[t] = makeScores(t === n ? (opts.finalAlarms ?? []) : (opts.earlyAlarms ?? []));
      ms[t] = 100 + t;
    }
  }
  return {
    id: opts.id ?? 1,
    params: { mechanism: "cover_bidding", n_firms: 8, n_tenders: n, cost_spread: null, seed: 7, cartel_size: null, cover: null },
    market: makeMarket({ collusive: opts.collusive ?? true, n }),
    screens: makeScreens(n),
    scores,
    ms,
    done: opts.done ?? true,
    error: null,
  };
}
