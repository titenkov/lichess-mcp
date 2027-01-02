import { expect, it, vi } from "vitest";
import { replay } from "../../src/chess/review.ts";
import type { Game } from "../../src/lichess/game.ts";
import { evaluateGame } from "../../src/mcp/evaluate-game.ts";
import analysedGame from "../fixtures/analysed-game.json" with { type: "json" };

it("stops before analysing a position after the deadline", async () => {
  const analyse = vi.fn(async () => ({
    depth: 1,
    lines: [{ score: { cp: 0 }, moves: ["e7e5"] }],
  }));
  const game = { ...analysedGame, analysis: undefined } as unknown as Game;
  const result = await evaluateGame(
    game,
    replay(["e4", "e5"]),
    { name: "Fake", analyse },
    { deadline: Date.now() - 1 },
  );
  expect(result).toBeUndefined();
  expect(analyse).not.toHaveBeenCalled();
});
