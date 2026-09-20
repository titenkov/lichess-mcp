import { expect, it } from "vitest";
import { SearchOutput } from "../../src/engine/uci.ts";

it("keeps the deepest line of each variation, scored for White", () => {
  const output = new SearchOutput("black");
  output.read("info string NNUE evaluation enabled");
  output.read("info depth 1 multipv 1 score cp 10 nodes 20 pv e7e5");
  output.read("info depth 9 multipv 2 score mate -3 nodes 90 pv a7a6 d1h5");
  output.read("info depth 9 multipv 1 score cp 25 nodes 90 pv c7c5 g1f3");
  output.read("info depth 10 multipv 1 score cp 900 lowerbound nodes 95 pv h7h6");
  expect(output.result()).toEqual({
    depth: 9,
    lines: [
      { score: { cp: -25 }, moves: ["c7c5", "g1f3"] },
      { score: { mate: 3 }, moves: ["a7a6", "d1h5"] },
    ],
  });
});
