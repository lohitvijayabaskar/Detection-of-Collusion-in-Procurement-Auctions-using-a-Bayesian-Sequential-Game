import type { AgentPolicy, ArmsRaceResult, BuyerResult, ChallengeResult, DefectionResult, ExplainResult, Market, Meta, RegulateResult, Scoreboard, SimParams, StreamEvent, Tour } from "./types";

async function call<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await errorText(res));
  return res.json() as Promise<T>;
}

async function errorText(res: Response): Promise<string> {
  let detail = res.statusText;
  try {
    const j = await res.json();
    detail = typeof j.detail === "string" ? j.detail : JSON.stringify(j.detail);
  } catch {
    /* keep the status text */
  }
  return detail;
}

export const getMeta = () => call<Meta>("/api/meta");
export const getScoreboard = () => call<Scoreboard>("/api/scoreboard");
export const getTour = () => call<Tour>("/api/tour");
export const getAgent = () => call<AgentPolicy>("/api/agent");
export const getArmsRace = () => call<ArmsRaceResult>("/api/armsrace");
export const postChallenge = (inflation: number, gap: number) => call<ChallengeResult>("/api/challenge", { inflation, gap });
export const postExplain = (m: Market) => call<ExplainResult>("/api/explain", { bids: m.bids, estimate: m.estimate, seed: m.seed, checkpoints: false });
export const postRegulate = (far: number, k: number) => call<RegulateResult>("/api/regulate", { far, k });
export const postBuyer = (rule: string) => call<BuyerResult>("/api/buyer", { rule });
export const getDefection = () => call<DefectionResult>("/api/defection");
export const simulate = (p: SimParams) => call<Market>("/api/simulate", p);

/** Split a server-sent-events buffer into complete events and the unfinished rest. */
export function parseSse(buffer: string): { events: StreamEvent[]; rest: string } {
  const parts = buffer.split("\n\n");
  const rest = parts.pop() ?? "";
  const events: StreamEvent[] = [];
  for (const block of parts) {
    const line = block.split("\n").find((l) => l.startsWith("data: "));
    if (line) events.push(JSON.parse(line.slice(6)) as StreamEvent);
  }
  return { events, rest };
}

/** Stream the detectors' scores for a market: one event per tender from the 10th. */
export async function streamScores(m: Market, onEvent: (e: StreamEvent) => void, signal?: AbortSignal): Promise<void> {
  const res = await fetch("/api/score/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ bids: m.bids, estimate: m.estimate, seed: m.seed }),
    signal,
  });
  if (!res.ok) throw new Error(await errorText(res));
  if (!res.body) throw new Error("the browser returned no response stream");
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const { events, rest } = parseSse(buffer);
    buffer = rest;
    events.forEach(onEvent);
  }
}
