import { createRequire } from "node:module";
import { afterAll, describe, expect, it } from "vitest";
import { Stockfish } from "../../src/engine/stockfish.ts";

const script = createRequire(import.meta.url).resolve("stockfish/bin/stockfish-19-lite-single.js");
const engine = new Stockfish(script);
afterAll(() => engine.close());

const MATE_IN_ONE = "6k1/5ppp/8/8/8/8/8/K3R3 w - - 0 1";

describe("Stockfish", () => {
  it("finds mate for either side, scored for White", async () => {
    const [white, black] = await Promise.all([
      engine.analyse(MATE_IN_ONE, { timeMs: 100 }),
      engine.analyse("k3r3/8/8/8/8/8/5PPP/6K1 b - - 0 1", { timeMs: 100 }),
    ]);
    expect(white.lines[0]).toEqual({ score: { mate: 1 }, moves: ["e1e8"] });
    expect(black.lines[0]).toEqual({ score: { mate: -1 }, moves: ["e8e1"] });
  });

  it("reports several lines", async () => {
    const { lines } = await engine.analyse(MATE_IN_ONE, { timeMs: 100, lines: 3 });
    expect(lines).toHaveLength(3);
  });

  it("starts again after the process is gone", async () => {
    engine.close();
    await expect(engine.analyse(MATE_IN_ONE, { timeMs: 50 })).resolves.toBeDefined();
  });

  it("fails instead of hanging when the engine cannot run", async () => {
    const broken = new Stockfish("/nonexistent/engine.js");
    await expect(broken.analyse(MATE_IN_ONE, { timeMs: 50 })).rejects.toThrow("Stockfish");
  });
});
