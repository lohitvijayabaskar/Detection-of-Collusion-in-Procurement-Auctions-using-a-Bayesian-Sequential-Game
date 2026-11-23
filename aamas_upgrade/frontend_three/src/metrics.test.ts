import { describe, expect, it } from "vitest";

import { ANY_OURS, auc, confusion, ledgerRates, rates, reading, rocCurve, runRecord, scoredTenders, type RunData } from "./metrics";

// Scores start after 10 tenders, so a run of 14 tenders has scored tenders 10..14 and `active` has 14 entries.
function run(active: boolean[], per: Record<string, [score: number, alarm: boolean, threshold?: number][]>): RunData {
  const scores: RunData["scores"] = {};
  const first = active.length - Math.max(0, ...Object.values(per).map((v) => v.length)) + 1;
  Object.entries(per).forEach(([det, rows]) => {
    rows.forEach(([score, alarm, threshold = 0.5], i) => {
      scores[first + i] = { ...scores[first + i], [det]: { score, alarm, threshold } };
    });
  });
  return { market: { truth: { active, collusive: active.some(Boolean) } }, scores };
}

const ACTIVE = [false, false, false, false, false, false, false, false, false, true, true, false, false, true];

describe("auc", () => {
  it("is 1 for a detector that ranks every collusive tender above every honest one", () => {
    expect(auc([1, 2, 3, 4], [false, false, true, true])).toBe(1);
  });
  it("is 0 for the inverted ranking", () => {
    expect(auc([4, 3, 2, 1], [false, false, true, true])).toBe(0);
  });
  it("is 0.5 when every score is equal", () => {
    expect(auc([5, 5, 5, 5], [true, false, true, false])).toBe(0.5);
  });
  it("counts a tie as half: pairs (2,2)=0.5, (2,1)=1, (3,2)=1, (3,1)=1 give 3.5/4", () => {
    expect(auc([2, 2, 3, 1], [true, false, true, false])).toBe(0.875);
  });
  it("is null when only one class is present, or when there are no tenders", () => {
    expect(auc([1, 2, 3], [true, true, true])).toBeNull();
    expect(auc([1, 2, 3], [false, false, false])).toBeNull();
    expect(auc([], [])).toBeNull();
  });
});

describe("confusion and rates", () => {
  // scored tenders 10..14, labelled active[t-1] = T, T, F, F, T; alarms T, F, F, T, T
  const r = run(ACTIVE, { full_gbm: [[0.9, true], [0.2, false], [0.1, false], [0.7, true], [0.8, true]] });
  it("counts tenders 10 to 14: TP at 10 and 14, FN at 11, FP at 13, TN at 12", () => {
    expect(confusion(r, "full_gbm")).toEqual({ tp: 2, fn: 1, fp: 1, tn: 1 });
  });
  it("gives TPR 2/3 and FPR 1/2", () => {
    expect(rates(confusion(r, "full_gbm"))).toEqual({ tpr: 2 / 3, fpr: 1 / 2 });
  });
  it("lists the scored tenders in order and ignores tenders 1 to 9", () => {
    expect(scoredTenders(r)).toEqual([10, 11, 12, 13, 14]);
  });
  it("returns null rates, not 0 or NaN, when a class is missing", () => {
    expect(rates({ tp: 0, fn: 0, fp: 2, tn: 3 })).toEqual({ tpr: null, fpr: 2 / 5 });
    expect(rates({ tp: 1, fn: 1, fp: 0, tn: 0 })).toEqual({ tpr: 1 / 2, fpr: null });
  });
  it("is all zero for a run with no scored tenders", () => {
    const empty = run(ACTIVE, {});
    expect(scoredTenders(empty)).toEqual([]);
    expect(confusion(empty, "full_gbm")).toEqual({ tp: 0, fn: 0, fp: 0, tn: 0 });
    expect(rates(confusion(empty, "full_gbm"))).toEqual({ tpr: null, fpr: null });
    expect(rocCurve(empty, "full_gbm")).toEqual({ points: [], auc: null, operating: null });
  });
});

describe("rocCurve", () => {
  const r = run(ACTIVE, { full_gbm: [[0.9, true], [0.2, false], [0.1, false], [0.7, true], [0.8, true]] });
  it("walks from (0,0) to (1,1) with one point per distinct score", () => {
    const { points } = rocCurve(r, "full_gbm");
    // collusive scores 0.9, 0.2, 0.8; honest scores 0.1, 0.7
    expect(points.map((p) => [p.fpr, p.tpr])).toEqual([
      [0, 0],
      [0, 1 / 3], // threshold 0.9
      [0, 2 / 3], // 0.8
      [1 / 2, 2 / 3], // 0.7
      [1 / 2, 1], // 0.2
      [1, 1], // 0.1
    ]);
  });
  it("has AUC 5/6: collusive 0.9, 0.2, 0.8 against honest 0.1, 0.7 win 5 of 6 pairs (only 0.2 against 0.7 loses)", () => {
    expect(rocCurve(r, "full_gbm").auc).toBeCloseTo(5 / 6, 12);
  });
  it("agrees with the area under the ROC points by the trapezoid rule", () => {
    const { points, auc: area } = rocCurve(r, "full_gbm");
    let sum = 0;
    for (let i = 1; i < points.length; i += 1) sum += ((points[i].fpr - points[i - 1].fpr) * (points[i].tpr + points[i - 1].tpr)) / 2;
    expect(sum).toBeCloseTo(area as number, 12);
  });
  it("marks the detector's own operating point at its alarm decisions", () => {
    expect(rocCurve(r, "full_gbm").operating).toEqual({ fpr: 1 / 2, tpr: 2 / 3 });
  });
  it("has no operating point when a rate is undefined", () => {
    const onlyHonest = run([false, false, false, false, false, false, false, false, false, false, false, false], {
      full_gbm: [[0.1, false], [0.2, true]],
    });
    expect(rocCurve(onlyHonest, "full_gbm").auc).toBeNull();
    expect(rocCurve(onlyHonest, "full_gbm").operating).toBeNull();
  });
});

describe("any of our four", () => {
  // At tender 12 the margins (score minus threshold) are -0.3, +0.2, -0.5, 0.0 and only `previous` alarms.
  const per = {
    full_gbm: [[0.5, false, 0.8]],
    previous: [[0.9, true, 0.7]],
    stat_auc: [[0.1, false, 0.6]],
    rl_screens: [[0.6, false, 0.6]],
    variance_screen: [[99, true, 0]],
  } as Parameters<typeof run>[1];
  it("takes the largest margin: 0.9 - 0.7 = 0.2 beats -0.3, -0.5 and 0.0, and ignores published detectors", () => {
    const r = reading(run(Array(12).fill(true), per).scores[12], ANY_OURS);
    expect(r?.score).toBeCloseTo(0.2, 12);
    expect(r).toMatchObject({ threshold: 0, alarm: true });
  });
  it("alarms only when one of the four alarms", () => {
    const quiet = { ...per, previous: [[0.5, false, 0.7]] } as Parameters<typeof run>[1];
    expect(reading(run(Array(12).fill(true), quiet).scores[12], ANY_OURS)?.alarm).toBe(false);
    expect(confusion(run(Array(12).fill(true), per), ANY_OURS)).toEqual({ tp: 1, fn: 0, fp: 0, tn: 0 });
  });
  it("has no reading when none of the four is present", () => {
    const only = run(Array(12).fill(true), { variance_screen: [[99, true, 0]] });
    expect(reading(only.scores[12], ANY_OURS)).toBeUndefined();
    expect(confusion(only, ANY_OURS)).toEqual({ tp: 0, fn: 0, fp: 0, tn: 0 });
  });
});

describe("ledger across runs", () => {
  const caught = run(Array(12).fill(true), { full_gbm: [[0.9, true]], previous: [[0.1, false]] });
  const missed = run(Array(12).fill(true), { full_gbm: [[0.2, false]], previous: [[0.1, false]] });
  const quiet = run(Array(12).fill(false), { full_gbm: [[0.2, false]], previous: [[0.1, false]] });
  const falseAlarm = run(Array(12).fill(false), { full_gbm: [[0.9, true]], previous: [[0.1, false]] });

  it("records the market-level truth and the alarm after the last tender", () => {
    expect(runRecord(caught)).toEqual({ collusive: true, alarmed: { full_gbm: true, previous: false } });
    expect(runRecord(quiet).collusive).toBe(false);
  });
  it("counts collusive runs alarmed and honest runs alarmed", () => {
    const rows = [caught, caught, missed, quiet, quiet, quiet, falseAlarm].map(runRecord);
    expect(ledgerRates(rows, "full_gbm")).toEqual({ collusiveRuns: 3, alarmedCollusive: 2, honestRuns: 4, alarmedHonest: 1, tpr: 2 / 3, fpr: 1 / 4 });
    expect(ledgerRates(rows, "previous")).toMatchObject({ alarmedCollusive: 0, alarmedHonest: 0, tpr: 0, fpr: 0 });
  });
  it("skips a run in which the detector never scored", () => {
    expect(ledgerRates([runRecord(run(Array(5).fill(true), {})), runRecord(caught)], "full_gbm")).toMatchObject({ collusiveRuns: 1, tpr: 1 });
  });
  it("applies the any-of-four rule to the final alarms", () => {
    const rows = [runRecord(missed), runRecord(run(Array(12).fill(true), { stat_auc: [[0.9, true]] }))];
    expect(ledgerRates(rows, ANY_OURS)).toMatchObject({ collusiveRuns: 2, alarmedCollusive: 1, tpr: 1 / 2 });
  });
  it("gives null rates when a class has no runs", () => {
    expect(ledgerRates([runRecord(caught)], "full_gbm")).toMatchObject({ tpr: 1, fpr: null, honestRuns: 0 });
  });
});
