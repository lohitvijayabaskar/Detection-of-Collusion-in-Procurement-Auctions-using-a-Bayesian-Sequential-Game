import type { Market, Meta, Scoreboard, ScoreResult, SimParams } from "./types";

async function call<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const j = await res.json();
      detail = typeof j.detail === "string" ? j.detail : JSON.stringify(j.detail);
    } catch {
      /* keep the status text */
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const getMeta = () => call<Meta>("/api/meta");
export const getScoreboard = () => call<Scoreboard>("/api/scoreboard");
export const simulate = (p: SimParams) => call<Market>("/api/simulate", p);
export const score = (m: Market) =>
  call<ScoreResult>("/api/score", { bids: m.bids, estimate: m.estimate, seed: m.seed });
