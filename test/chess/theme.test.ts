import { expect, it } from "vitest";
import type { Score } from "../../src/chess/evaluation.ts";
import { themeOf } from "../../src/chess/theme.ts";

const mistake = (before: Score, after: Score, better = "Nf3") => ({
  ply: 0,
  judgment: "blunder" as const,
  loss: 50,
  before: { score: before, bestLine: [better] },
  after: { score: after },
});

it.each([
  ["missed mate", "white", mistake({ mate: 2 }, { cp: 100 })],
  ["missed mate", "black", mistake({ mate: -2 }, { mate: 3 })],
  ["allowed mate", "white", mistake({ cp: 0 }, { mate: -1 })],
  ["threw away a win", "black", mistake({ cp: -600 }, { cp: 0 })],
  ["missed capture", "white", mistake({ cp: 200 }, { cp: 0 }, "Bxf7+")],
  ["other", "white", mistake({ cp: 0 }, { cp: -300 })],
] as const)("%s for %s", (theme, side, given) => {
  expect(themeOf(given, side)).toBe(theme);
});
