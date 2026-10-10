import { describe, expect, it } from "vitest";
import { finalScore, replay, reviewGame } from "../../src/chess/review.ts";

const FOOLS_MATE = ["f3", "e5", "g4", "Qh4#"];

describe("reviewGame", () => {
  it("finds the moves that lost the game and what was better", () => {
    const positions = replay(FOOLS_MATE);
    const review = reviewGame(positions, FOOLS_MATE, [
      { score: { cp: 20 } },
      { score: { cp: -40 }, bestLine: ["e5"] },
      { score: { cp: -40 }, bestLine: ["d4", "exd4", "Qxd4", "Nc6", "Qd1", "Nf6", "Nc3"] },
      { score: { mate: -1 }, bestLine: ["Qh4#"] },
      { score: finalScore(positions[4] as never) ?? { cp: 0 } },
    ]);
    expect(review.keyMoments).toEqual([
      {
        move: "1. f3",
        judgment: "inaccuracy",
        evaluation: { before: "+0.20", after: "-0.40" },
        better: undefined,
      },
      {
        move: "2. g4",
        judgment: "blunder",
        evaluation: { before: "-0.40", after: "#-1" },
        better: "d4 exd4 Qxd4 Nc6 Qd1 Nf6",
      },
    ]);
    expect(review.white).toMatchObject({ inaccuracies: 1, mistakes: 0, blunders: 1 });
    expect(review.black).toEqual({ accuracy: 100, inaccuracies: 0, mistakes: 0, blunders: 0 });
  });

  it("trusts the verdict that came with an evaluation", () => {
    const review = reviewGame(
      replay(["e4"]),
      ["e4"],
      [{ score: { cp: 0 }, judgment: "mistake" }, { score: { cp: 0 } }],
    );
    expect(review.white.mistakes).toBe(1);
  });

  it("starts with black when the position does", () => {
    const fen = "4k3/8/8/8/8/8/8/4K2R b K - 0 1";
    const review = reviewGame(
      replay(["Kd7"], fen),
      ["Kd7"],
      [{ score: { cp: 0 } }, { score: { cp: 500 } }],
    );
    expect(review.keyMoments[0]).toMatchObject({ move: "1... Kd7", judgment: "blunder" });
    expect(review.white.accuracy).toBeUndefined();
  });
});

describe("finalScore", () => {
  it.each([
    [
      "checkmate by black",
      "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3",
      { mate: -1 },
    ],
    ["stalemate", "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1", { cp: 0 }],
    ["a game that goes on", undefined, undefined],
  ])("knows %s", (_, fen, score) => {
    expect(finalScore(replay([], fen)[0] as never)).toEqual(score);
  });
});
