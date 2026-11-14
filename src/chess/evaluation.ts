/** An evaluation from White's point of view, in centipawns or moves until mate. */
export type Score = { cp: number } | { mate: number };

export type Judgment = "inaccuracy" | "mistake" | "blunder";

export const EVEN: Score = { cp: 0 };

/**
 * White's winning chances from 0 to 100, using the curve Lichess fitted to real games.
 * https://lichess.org/page/accuracy
 */
export function winPercent(score: Score): number {
  const cp = "mate" in score ? (score.mate > 0 ? 1000 : -1000) : clamp(score.cp, -1000, 1000);
  return 100 / (1 + Math.exp(-0.00368208 * cp));
}

/** "+0.35", "-1.20", "#4" or "#-4". */
export function formatScore(score: Score): string {
  if ("mate" in score) return `#${score.mate}`;
  return `${score.cp > 0 ? "+" : ""}${(score.cp / 100).toFixed(2)}`;
}

/** Judges a move by the winning chances (0 to 100) it gave away. */
export function judge(loss: number): Judgment | undefined {
  if (loss >= 15) return "blunder";
  if (loss >= 10) return "mistake";
  if (loss >= 5) return "inaccuracy";
  return undefined;
}

/** How close a move came to keeping the player's winning chances, from 0 to 100. */
export function moveAccuracy(loss: number): number {
  if (loss <= 0) return 100;
  return clamp(
    103.1668100711649 * Math.exp(-0.04354415386753951 * loss) - 2.166924740191411,
    0,
    100,
  );
}

/**
 * Combines move accuracies into one figure per player, as Lichess does: moves played in volatile
 * stretches weigh more while a harmonic mean keeps single disasters visible.
 *
 * `wins` holds White's winning chances for the starting position and after every move.
 */
export function gameAccuracy(
  wins: readonly number[],
  firstToMove: "white" | "black" = "white",
): { white: number | undefined; black: number | undefined } {
  const plies = wins.length - 1;
  const size = clamp(Math.floor(plies / 10), 2, 8);
  const windows = [
    ...Array.from({ length: Math.max(0, Math.min(size, wins.length) - 2) }, () =>
      wins.slice(0, size),
    ),
    ...Array.from({ length: Math.max(0, wins.length - size + 1) }, (_, i) =>
      wins.slice(i, i + size),
    ),
  ];

  const moves = { white: [] as WeightedAccuracy[], black: [] as WeightedAccuracy[] };
  for (let ply = 0; ply < plies; ply++) {
    const mover = (ply % 2 === 0) === (firstToMove === "white") ? "white" : "black";
    const change = (wins[ply] as number) - (wins[ply + 1] as number);
    moves[mover].push({
      accuracy: moveAccuracy(mover === "white" ? change : -change),
      weight: clamp(standardDeviation(windows[ply] ?? []), 0.5, 12),
    });
  }
  return { white: combine(moves.white), black: combine(moves.black) };
}

interface WeightedAccuracy {
  accuracy: number;
  weight: number;
}

function combine(moves: readonly WeightedAccuracy[]): number | undefined {
  if (moves.length === 0) return undefined;
  const weight = sum(moves.map((move) => move.weight));
  const weighted = sum(moves.map((move) => move.accuracy * move.weight)) / weight;
  const harmonic = moves.length / sum(moves.map((move) => 1 / Math.max(1, move.accuracy)));
  return (weighted + harmonic) / 2;
}

function standardDeviation(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const mean = sum(values) / values.length;
  return Math.sqrt(sum(values.map((value) => (value - mean) ** 2)) / values.length);
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
