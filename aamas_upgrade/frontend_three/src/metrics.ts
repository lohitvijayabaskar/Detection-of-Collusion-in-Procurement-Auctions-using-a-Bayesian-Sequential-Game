import { OURS } from "./logic";
import type { DetScore, Run, Scores } from "./types";

/** The part of a run the metrics read: ground truth per tender and every detector's score after t tenders. */
export interface RunData {
  market: { truth: { active: boolean[]; collusive: boolean } };
  scores: Run["scores"];
}

/** A stand-in detector: alarms when any of our four alarms. Not one of the 13 studied detectors. */
export const ANY_OURS = "any_of_ours";

export interface Confusion {
  tp: number;
  fn: number;
  fp: number;
  tn: number;
}
export interface Rates {
  tpr: number | null;
  fpr: number | null;
}
export interface RocPoint {
  fpr: number;
  tpr: number;
  threshold: number;
}

/** A detector's reading after some tenders. For ANY_OURS the score is the largest score-minus-threshold margin of our four. */
export function reading(scores: Scores, detector: string): DetScore | undefined {
  if (detector !== ANY_OURS) return scores[detector];
  const ours = OURS.map((d) => scores[d]).filter((s): s is DetScore => s !== undefined);
  if (ours.length === 0) return undefined;
  return {
    score: Math.max(...ours.map((s) => s.score - s.threshold)),
    threshold: 0,
    alarm: ours.some((s) => s.alarm),
  };
}

/** Tenders after which the detectors have scored (from the 10th on), in order. */
export function scoredTenders(run: RunData): number[] {
  return Object.keys(run.scores)
    .map(Number)
    .sort((a, b) => a - b);
}

/** One entry per scored tender t: the truth of tender t and the detector's reading after t tenders. */
function labelled(run: RunData, detector: string): { y: boolean; r: DetScore }[] {
  const out: { y: boolean; r: DetScore }[] = [];
  for (const t of scoredTenders(run)) {
    const r = reading(run.scores[t], detector);
    if (r !== undefined) out.push({ y: run.market.truth.active[t - 1] === true, r });
  }
  return out;
}

export function confusion(run: RunData, detector: string): Confusion {
  const c: Confusion = { tp: 0, fn: 0, fp: 0, tn: 0 };
  for (const { y, r } of labelled(run, detector)) {
    if (y) c[r.alarm ? "tp" : "fn"] += 1;
    else c[r.alarm ? "fp" : "tn"] += 1;
  }
  return c;
}

/** A rate whose denominator is 0 is null, never 0 or NaN. */
export function rates(c: Confusion): Rates {
  return {
    tpr: c.tp + c.fn > 0 ? c.tp / (c.tp + c.fn) : null,
    fpr: c.fp + c.tn > 0 ? c.fp / (c.fp + c.tn) : null,
  };
}

/** Area under the ROC curve by the rank (Mann-Whitney) method, ties counted as half. Null unless both classes are present. */
export function auc(scores: number[], positive: boolean[]): number | null {
  const p = positive.filter(Boolean).length;
  const n = positive.length - p;
  if (p === 0 || n === 0) return null;
  const order = scores.map((s, i) => [s, i] as const).sort((a, b) => a[0] - b[0]);
  const rank = new Array<number>(scores.length);
  for (let i = 0; i < order.length; ) {
    let j = i;
    while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j += 1;
    for (let k = i; k <= j; k += 1) rank[order[k][1]] = (i + j) / 2 + 1;
    i = j + 1;
  }
  const rankSum = positive.reduce((sum, y, i) => (y ? sum + rank[i] : sum), 0);
  return (rankSum - (p * (p + 1)) / 2) / (p * n);
}

export function rocCurve(
  run: RunData,
  detector: string,
): { points: RocPoint[]; auc: number | null; operating: { fpr: number; tpr: number } | null } {
  const rows = labelled(run, detector);
  const p = rows.filter((x) => x.y).length;
  const n = rows.length - p;
  const area = auc(
    rows.map((x) => x.r.score),
    rows.map((x) => x.y),
  );
  const { tpr, fpr } = rates(confusion(run, detector));
  const operating = tpr !== null && fpr !== null ? { fpr, tpr } : null;
  if (p === 0 || n === 0) return { points: [], auc: area, operating };
  const thresholds = [...new Set(rows.map((x) => x.r.score))].sort((a, b) => b - a);
  const points: RocPoint[] = [{ fpr: 0, tpr: 0, threshold: Infinity }];
  for (const threshold of thresholds) {
    const above = rows.filter((x) => x.r.score >= threshold);
    points.push({
      fpr: above.filter((x) => !x.y).length / n,
      tpr: above.filter((x) => x.y).length / p,
      threshold,
    });
  }
  return { points, auc: area, operating };
}

/** One finished run, reduced to what the session ledger needs. */
export interface RunRecord {
  collusive: boolean;
  alarmed: Record<string, boolean>;
}

/** The market-level verdict is each detector's alarm after the last scored tender. */
export function runRecord(run: RunData): RunRecord {
  const ts = scoredTenders(run);
  const alarmed: Record<string, boolean> = {};
  if (ts.length > 0) {
    for (const [d, s] of Object.entries(run.scores[ts[ts.length - 1]])) alarmed[d] = s.alarm;
  }
  return { collusive: run.market.truth.collusive, alarmed };
}

export interface LedgerRates {
  collusiveRuns: number;
  alarmedCollusive: number;
  honestRuns: number;
  alarmedHonest: number;
  tpr: number | null;
  fpr: number | null;
}

export function ledgerRates(records: RunRecord[], detector: string): LedgerRates {
  const out: LedgerRates = { collusiveRuns: 0, alarmedCollusive: 0, honestRuns: 0, alarmedHonest: 0, tpr: null, fpr: null };
  for (const rec of records) {
    const alarm = detector === ANY_OURS ? anyOurs(rec.alarmed) : rec.alarmed[detector];
    if (alarm === undefined) continue;
    if (rec.collusive) {
      out.collusiveRuns += 1;
      if (alarm) out.alarmedCollusive += 1;
    } else {
      out.honestRuns += 1;
      if (alarm) out.alarmedHonest += 1;
    }
  }
  if (out.collusiveRuns > 0) out.tpr = out.alarmedCollusive / out.collusiveRuns;
  if (out.honestRuns > 0) out.fpr = out.alarmedHonest / out.honestRuns;
  return out;
}

function anyOurs(alarmed: Record<string, boolean>): boolean | undefined {
  const own = OURS.filter((d) => d in alarmed);
  return own.length === 0 ? undefined : own.some((d) => alarmed[d]);
}
