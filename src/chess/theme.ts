import { type Score, winPercent } from "./evaluation.ts";
import type { Mistake } from "./review.ts";

/** What went wrong with a bad move, as far as the evaluations and the better move tell. */
export type Theme =
  "missed mate" | "allowed mate" | "threw away a win" | "missed capture" | "other";

const WINNING = 75;
const NO_LONGER_WINNING = 60;

export function themeOf({ before, after }: Mistake, side: "white" | "black"): Theme {
  const mates = (score: Score) => "mate" in score && score.mate > 0 === (side === "white");
  const isMated = (score: Score) => "mate" in score && !mates(score);
  const chances = (score: Score) =>
    side === "white" ? winPercent(score) : 100 - winPercent(score);

  if (mates(before.score) && !mates(after.score)) return "missed mate";
  if (isMated(after.score) && !isMated(before.score)) return "allowed mate";
  if (chances(before.score) >= WINNING && chances(after.score) <= NO_LONGER_WINNING) {
    return "threw away a win";
  }
  return before.bestLine?.[0]?.includes("x") ? "missed capture" : "other";
}
