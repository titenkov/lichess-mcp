import type { EngineAnalysis, EngineLine } from "./engine.ts";

/** Collects the `info` lines of one UCI search and keeps the deepest result for every line. */
export class SearchOutput {
  readonly #sign: 1 | -1;
  readonly #lines = new Map<number, EngineLine>();
  #depth = 0;

  /** UCI scores are from the side to move, ours are from White. */
  constructor(sideToMove: "white" | "black") {
    this.#sign = sideToMove === "white" ? 1 : -1;
  }

  read(line: string): void {
    // Bounds are guesses the engine makes halfway through a search.
    if (!line.startsWith("info ") || /\b(lowerbound|upperbound)\b/.test(line)) return;
    const score = /\bscore (cp|mate) (-?\d+)/.exec(line);
    const moves = / pv (.+)$/.exec(line);
    if (!score || !moves) return;

    // Adding 0 turns -0 into 0.
    const value = Number(score[2]) * this.#sign + 0;
    this.#depth = Number(/\bdepth (\d+)/.exec(line)?.[1] ?? 0);
    this.#lines.set(Number(/\bmultipv (\d+)/.exec(line)?.[1] ?? 1), {
      score: score[1] === "mate" ? { mate: value } : { cp: value },
      moves: (moves[1] as string).trim().split(/\s+/),
    });
  }

  result(): EngineAnalysis {
    const lines = [...this.#lines].sort(([a], [b]) => a - b).map(([, line]) => line);
    return { depth: this.#depth, lines };
  }
}
