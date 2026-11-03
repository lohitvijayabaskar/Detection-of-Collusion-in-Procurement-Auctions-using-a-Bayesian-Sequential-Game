import { describe, expect, it } from "vitest";

import { activeBands, bannerState, currentScores, cvSeries, tickMarks } from "./logic";
import { makeResult } from "./test/fixtures";

describe("currentScores", () => {
  const result = makeResult(30, ["full_gbm"], ["previous"]);
  it("uses the final scores once every tender has been seen", () => {
    const r = currentScores(result, 30, 30);
    expect(r.at).toBe(30);
    expect(r.scores?.full_gbm.alarm).toBe(true);
  });
  it("uses the latest checkpoint at or before t", () => {
    const r = currentScores(result, 17, 30);
    expect(r.at).toBe(15);
    expect(r.scores?.previous.alarm).toBe(true);
    expect(r.scores?.full_gbm.alarm).toBe(false);
  });
  it("has no scores before the first checkpoint", () => {
    expect(currentScores(result, 9, 30)).toEqual({ scores: null, at: 0 });
  });
  it("picks a checkpoint exactly at t", () => {
    expect(currentScores(result, 10, 30).at).toBe(10);
  });
});

describe("activeBands", () => {
  it("merges consecutive active tenders into one band", () => {
    expect(activeBands([true, true, false, true], 4)).toEqual([
      { from: 0.5, to: 2.5 },
      { from: 3.5, to: 4.5 },
    ]);
  });
  it("ignores tenders after t and inactive ones", () => {
    expect(activeBands([false, true, true, true], 2)).toEqual([{ from: 1.5, to: 2.5 }]);
    expect(activeBands([false, false], 2)).toEqual([]);
  });
});

describe("tickMarks", () => {
  it("starts at 1 and steps by five up to n", () => {
    expect(tickMarks(30)).toEqual([1, 5, 10, 15, 20, 25, 30]);
    expect(tickMarks(23)).toEqual([1, 5, 10, 15, 20]);
  });
});

describe("cvSeries", () => {
  const scores = Array.from({ length: 20 }, (_, i) => -(20 - i) / 20); // tenders 17..20 are the tightest
  it("flags the top tenth judged over all tenders, even when only part is shown", () => {
    const all = cvSeries(scores, 20);
    const flagged = all.filter((d) => d.flagged).map((d) => d.tender);
    expect(flagged).toEqual([19, 20]);
    const partial = cvSeries(scores, 10);
    expect(partial).toHaveLength(10);
    expect(partial.some((d) => d.flagged)).toBe(false);
  });
  it("maps scores onto 0 to 1 bars", () => {
    const bars = cvSeries([-0.9, -0.1], 2);
    expect(bars[0].v).toBeCloseTo(0.1);
    expect(bars[1].v).toBeCloseTo(0.9);
  });
});

describe("bannerState", () => {
  it("covers the four cases", () => {
    expect(bannerState(true, 0)).toBe("evaded");
    expect(bannerState(true, 3)).toBe("caught");
    expect(bannerState(false, 0)).toBe("honest_quiet");
    expect(bannerState(false, 1)).toBe("false_alarm");
  });
});
