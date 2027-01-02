import type { Judgment, Score } from "../chess/evaluation.ts";
import { lineToSan, type Position, toFen } from "../chess/position.ts";
import { finalScore, type PositionEvaluation } from "../chess/review.ts";
import type { Engine } from "../engine/engine.ts";
import type { Game } from "../lichess/game.ts";

/** What Lichess assumes the starting position is worth. */
const START_SCORE: Score = { cp: 15 };
const GAME_TIME_MS = 20_000;

interface EvaluateGameOptions {
  timeMs?: number;
  /** Stop before starting another position when this time has passed. */
  deadline?: number;
}

/** Uses the analysis stored on Lichess or else the engine. Without either there is no result. */
export async function evaluateGame(
  game: Game,
  positions: readonly Position[],
  engine: Engine | undefined,
  options: EvaluateGameOptions = {},
): Promise<{ source: string; evaluations: PositionEvaluation[] } | undefined> {
  if (game.analysis?.length) {
    return { source: "Lichess", evaluations: fromStoredAnalysis(game.analysis, positions) };
  }
  if (!engine) return undefined;

  const engineTimeMs = options.timeMs ?? GAME_TIME_MS;
  const evaluations: PositionEvaluation[] = [];
  for (const [index, position] of positions.entries()) {
    const final = finalScore(position);
    if (final) {
      evaluations.push({ score: final });
      continue;
    }
    if (options.deadline !== undefined && Date.now() >= options.deadline) return undefined;
    const positionsLeft = positions.length - index;
    const timeMs =
      options.deadline === undefined
        ? Math.round(Math.min(200, Math.max(10, engineTimeMs / positions.length)))
        : Math.max(1, Math.min(200, Math.floor((options.deadline - Date.now()) / positionsLeft)));
    const { lines } = await engine.analyse(toFen(position), { timeMs });
    const [best] = lines;
    if (!best) throw new Error(`${engine.name} returned no line for ${toFen(position)}`);
    evaluations.push({ score: best.score, bestLine: lineToSan(position, best.moves) });
  }
  return { source: engine.name, evaluations };
}

/**
 * Lichess stores an entry per move: the evaluation after it, plus a verdict and a better line when
 * it was bad. Those two are about the position before the move.
 */
function fromStoredAnalysis(
  analysis: NonNullable<Game["analysis"]>,
  positions: readonly Position[],
): PositionEvaluation[] {
  const scores: Score[] = [START_SCORE];
  for (const [index, entry] of analysis.entries()) {
    const position = positions[index + 1];
    if (!position) break;
    scores.push(finalScore(position) ?? toScore(entry));
  }
  // The analysis leaves out a final checkmate.
  const last = positions[scores.length];
  const final = last && finalScore(last);
  if (final) scores.push(final);

  return scores.map((score, ply) => ({
    score,
    bestLine: analysis[ply]?.variation?.split(" "),
    judgment: toJudgment(analysis[ply]?.judgment?.name),
  }));
}

function toJudgment(name: string | undefined): Judgment | null {
  const judgments: readonly Judgment[] = ["inaccuracy", "mistake", "blunder"];
  return judgments.find((judgment) => judgment === name?.toLowerCase()) ?? null;
}

export function toScore({
  mate,
  cp,
  eval: evaluation,
}: {
  mate?: number;
  cp?: number;
  eval?: number;
}) {
  return mate === undefined ? { cp: cp ?? evaluation ?? 0 } : { mate };
}
