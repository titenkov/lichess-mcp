import type { Score } from "../chess/evaluation.ts";

export interface EngineLine {
  score: Score;
  /** The principal variation, in UCI. */
  moves: string[];
}

export interface EngineAnalysis {
  depth: number;
  lines: EngineLine[];
}

export interface SearchLimits {
  /** Thinking time in milliseconds. */
  timeMs: number;
  /** How many alternative lines to report. */
  lines?: number;
}

/** A chess engine that can evaluate any legal, unfinished position. */
export interface Engine {
  readonly name: string;
  analyse(fen: string, limits: SearchLimits): Promise<EngineAnalysis>;
}
