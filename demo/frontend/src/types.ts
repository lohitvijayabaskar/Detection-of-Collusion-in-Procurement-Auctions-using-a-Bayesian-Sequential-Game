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
export interface ScoreResult {
  final: Scores;
  tender_cv_score: number[];
  checkpoints: { tenders: number; scores: Scores }[];
}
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
export interface RunRecord {
  id: number;
  params: SimParams;
  collusive: boolean;
  members: number;
  caughtOurs: number;
  scores: Scores;
}
