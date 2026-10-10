import {
  formatScore,
  gameAccuracy,
  type Judgment,
  judge,
  type Score,
  winPercent,
} from "./evaluation.ts";
import { createPosition, moveNumber, type Position, playMove } from "./position.ts";

/** What is known about one position of a game. */
export interface PositionEvaluation {
  score: Score;
  /** The best continuation from here, in SAN. */
  bestLine?: string[] | undefined;
  /** A ready verdict on the move played from here: null for a good one, undefined to judge it. */
  judgment?: Judgment | null | undefined;
}

export interface KeyMoment {
  move: string;
  judgment: Judgment;
  evaluation: { before: string; after: string };
  better?: string | undefined;
}

export interface PlayerReview {
  accuracy: number | undefined;
  inaccuracies: number;
  mistakes: number;
  blunders: number;
}

export interface GameReview {
  white: PlayerReview;
  black: PlayerReview;
  keyMoments: KeyMoment[];
}

const LINE_LENGTH = 6;

/** Every position of a game, from the start to the last move. */
export function replay(moves: readonly string[], initialFen?: string): Position[] {
  const position = createPosition(initialFen);
  const positions = [position.clone()];
  for (const move of moves) {
    playMove(position, move);
    positions.push(position.clone());
  }
  return positions;
}

/** The score of a position nobody can play on from, which engines don't evaluate. */
export function finalScore(position: Position): Score | undefined {
  if (!position.isEnd()) return undefined;
  if (!position.isCheckmate()) return { cp: 0 };
  return { mate: position.turn === "white" ? -1 : 1 };
}

/**
 * Turns an evaluation of every position into a review of the moves between them.
 * `evaluations[i]` belongs to the position before `moves[i]`; the last one to the final position.
 */
export function reviewGame(
  positions: readonly Position[],
  moves: readonly string[],
  evaluations: readonly PositionEvaluation[],
): GameReview {
  const wins = evaluations.map(({ score }) => winPercent(score));
  const accuracy = gameAccuracy(wins, positions[0]?.turn);
  const count = { white: emptyCount(), black: emptyCount() };
  const keyMoments: KeyMoment[] = [];

  for (let ply = 0; ply + 1 < evaluations.length; ply++) {
    const position = positions[ply] as Position;
    const before = evaluations[ply] as PositionEvaluation;
    const after = evaluations[ply + 1] as PositionEvaluation;
    const change = (wins[ply] as number) - (wins[ply + 1] as number);
    const judgment =
      before.judgment === undefined
        ? judge(position.turn === "white" ? change : -change)
        : before.judgment;
    if (!judgment) continue;

    count[position.turn][judgment]++;
    keyMoments.push({
      move: `${moveNumber(position)} ${moves[ply]}`,
      judgment,
      evaluation: { before: formatScore(before.score), after: formatScore(after.score) },
      better: before.bestLine?.slice(0, LINE_LENGTH).join(" ") || undefined,
    });
  }

  return {
    white: toReview(accuracy.white, count.white),
    black: toReview(accuracy.black, count.black),
    keyMoments,
  };
}

type Count = Record<Judgment, number>;

function emptyCount(): Count {
  return { inaccuracy: 0, mistake: 0, blunder: 0 };
}

function toReview(accuracy: number | undefined, count: Count): PlayerReview {
  return {
    accuracy: accuracy === undefined ? undefined : Math.round(accuracy),
    inaccuracies: count.inaccuracy,
    mistakes: count.mistake,
    blunders: count.blunder,
  };
}
