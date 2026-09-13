import { describe, expect, it } from "vitest";
import {
  EVEN,
  formatScore,
  gameAccuracy,
  judge,
  moveAccuracy,
  type Score,
  winPercent,
} from "../../src/chess/evaluation.ts";
import game from "../fixtures/analysed-game.json" with { type: "json" };

describe("winPercent", () => {
  it("is symmetric and treats mate as a decided game", () => {
    expect(winPercent(EVEN)).toBe(50);
    expect(winPercent({ cp: 200 }) + winPercent({ cp: -200 })).toBeCloseTo(100);
    expect(winPercent({ mate: 3 })).toBe(winPercent({ cp: 5000 }));
    expect(winPercent({ mate: -3 })).toBeLessThan(3);
  });
});

it("formats scores", () => {
  expect([{ cp: 35 }, { cp: -120 }, EVEN, { mate: 4 }, { mate: -4 }].map(formatScore)).toEqual([
    "+0.35",
    "-1.20",
    "0.00",
    "#4",
    "#-4",
  ]);
});

it("judges moves by lost winning chances", () => {
  expect([4.9, 5, 10, 15].map(judge)).toEqual([undefined, "inaccuracy", "mistake", "blunder"]);
});

describe("accuracy", () => {
  it("is perfect without a loss and falls as the loss grows", () => {
    expect(moveAccuracy(-3)).toBe(100);
    expect(moveAccuracy(10)).toBeGreaterThan(moveAccuracy(20));
    expect(moveAccuracy(100)).toBe(0);
  });

  it("agrees with Lichess on a real game", () => {
    const wins = [{ cp: 15 }, ...game.analysis.map(toScore)].map(winPercent);
    const accuracy = gameAccuracy(wins);
    expect(Math.abs((accuracy.white ?? 0) - game.players.white.analysis.accuracy)).toBeLessThan(2);
    expect(Math.abs((accuracy.black ?? 0) - game.players.black.analysis.accuracy)).toBeLessThan(2);
  });

  it("has no figure for a player who never moved", () => {
    expect(gameAccuracy([50])).toEqual({ white: undefined, black: undefined });
    expect(gameAccuracy([50, 50])).toEqual({ white: 100, black: undefined });
    expect(gameAccuracy([50, 50], "black")).toEqual({ white: undefined, black: 100 });
  });
});

function toScore(entry: { eval?: number; mate?: number }): Score {
  return entry.mate === undefined ? { cp: entry.eval ?? 0 } : { mate: entry.mate };
}
