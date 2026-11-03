import { afterEach, describe, expect, it, vi } from "vitest";

import { getMeta, score, simulate } from "./api";
import { makeMarket } from "./test/fixtures";

function mockFetch(status: number, body: unknown) {
  const fn = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    statusText: "Status text",
    json: async () => body,
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => vi.unstubAllGlobals());

describe("api client", () => {
  it("GETs meta without a body", async () => {
    const fn = mockFetch(200, { mechanisms: [] });
    await getMeta();
    expect(fn).toHaveBeenCalledWith("/api/meta", expect.objectContaining({ method: "GET", body: undefined }));
  });

  it("POSTs simulation parameters as JSON", async () => {
    const fn = mockFetch(200, makeMarket());
    const params = { mechanism: "rotation", n_firms: 10, n_tenders: 25, cost_spread: null, seed: 3, cartel_size: null, cover: null };
    await simulate(params);
    const [url, init] = fn.mock.calls[0];
    expect(url).toBe("/api/simulate");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({ "Content-Type": "application/json" });
    expect(JSON.parse(init.body)).toEqual(params);
  });

  it("sends only bids, estimate and seed when scoring", async () => {
    const fn = mockFetch(200, { final: {}, tender_cv_score: [], checkpoints: [] });
    const m = makeMarket();
    await score(m);
    expect(JSON.parse(fn.mock.calls[0][1].body)).toEqual({ bids: m.bids, estimate: m.estimate, seed: m.seed });
  });

  it("turns a string detail into the error message", async () => {
    mockFetch(422, { detail: "n_firms must be between 6 and 30" });
    await expect(getMeta()).rejects.toThrow("n_firms must be between 6 and 30");
  });

  it("stringifies a structured detail and falls back to the status text", async () => {
    mockFetch(422, { detail: [{ loc: ["body", "seed"], msg: "bad" }] });
    await expect(getMeta()).rejects.toThrow(/bad/);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500, statusText: "Boom", json: async () => { throw new Error("no json"); } }));
    await expect(getMeta()).rejects.toThrow("Boom");
  });
});
