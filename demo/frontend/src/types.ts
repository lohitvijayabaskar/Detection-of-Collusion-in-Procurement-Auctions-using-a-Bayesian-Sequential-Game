export interface Mechanism {
  name: string;
  collusive: boolean;
  in_scope: boolean;
}
export interface DetectorInfo {
  name: string;
  ours: boolean;
  credited: boolean;
}
export interface Meta {
  mechanisms: Mechanism[];
  limits: Record<string, [number, number]>;
  cover_parameters: string[];
  detectors: DetectorInfo[];
  real_scoreboard_enabled: boolean;
}
export interface Market {
  mechanism: string;
  seed: number;
  n_firms: number;
  n_tenders: number;
  bids: (number | null)[][];
  estimate: number[];
  winners: number[];
  truth: {
    collusive: boolean;
    members: number[];
    active: boolean[];
    parameters: Record<string, number>;
  };
}
export interface DetScore {
  score: number;
  threshold: number;
  alarm: boolean;
}
export type Scores = Record<string, DetScore>;

/** The seven literature screens of each tender's own bids, and the CV rank (1 = tightest). */
export interface TenderScreens {
  screens: Record<string, (number | null)[]>;
  cv_rank: (number | null)[];
}

export type StreamEvent =
  | ({ type: "screens" } & TenderScreens)
  | { type: "checkpoint"; tenders: number; scores: Scores; ms: number }
  | { type: "done"; tenders: number }
  | { type: "error"; detail: string };

export interface Scoreboard {
  simulated_macro_auc: Record<string, number>;
  real: Record<string, number> | null;
}
export interface SimParams {
  mechanism: string;
  n_firms: number;
  n_tenders: number;
  cost_spread: number | null;
  seed: number;
  cartel_size: number | null;
  cover: Record<string, number> | null;
}

export interface TourStory {
  id: string;
  title: string;
  caption: string;
  /** As written by scripts/tools/make_demo_tour.py: optional keys may be missing. */
  params: Partial<SimParams> & Pick<SimParams, "mechanism" | "n_firms" | "n_tenders" | "seed">;
  recorded: {
    outcome: string;
    alarmed_ours: string[];
    first_alarm_tender: Record<string, number | null>;
    final: Record<string, { score: number; alarm: boolean }>;
  };
}
export interface Tour {
  stories: TourStory[];
}

/** One run of the market, with everything the stream has delivered so far. */
export interface Run {
  id: number;
  params: SimParams;
  market: Market;
  screens: TenderScreens | null;
  scores: Record<number, Scores>; // by number of tenders seen
  ms: Record<number, number>; // server time per prefix
  done: boolean;
  error: string | null;
}

export interface AgentArm {
  inflation: number;
  gap: number;
  overcharge: number;
  pulls: number;
  evasion_rate: number | null;
  mean_reward: number | null;
}
export interface AgentEvaluation {
  n: number;
  evasion_rate: number;
  mean_overcharge: number;
  overcharge_if_undetected: number;
  cover: Record<string, number>;
}
/** What the adaptive cartel agent learned (demo/backend/agent_policy.json). */
export interface AgentPolicy {
  generated_with: { rounds: number; train_seed_start: number };
  definition: { regulator: string; evaded: string; reward: string; cartel: { scheme: string; firms: number; tenders: number; size: number } };
  arms: AgentArm[];
  trajectory: { round: number; arm: number; evaded: boolean; reward: number }[];
  best: number;
  best_params: Record<string, number>;
  heldout: { seeds: [number, number]; default_cartel: AgentEvaluation; learned_cartel: AgentEvaluation };
}
