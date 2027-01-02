import { describe, expect, it, vi } from "vitest";
import type { Engine } from "../../src/engine/engine.ts";
import analysedGame from "../fixtures/analysed-game.json" with { type: "json" };
import { connect } from "../support.ts";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const nothingOngoing = { "GET /api/account/playing": { nowPlaying: [] } };

function fakeEngine(): Engine {
  return {
    name: "Fake engine",
    analyse: vi.fn(async (fen: string) => ({
      depth: 12,
      lines: [
        { score: { cp: 30 }, moves: fen.includes(" w ") ? ["e2e4", "c7c5"] : ["e7e5", "g1f3"] },
      ],
    })),
  };
}

describe("evaluate_position", () => {
  it("prefers the Lichess cloud and shows lines in SAN", async () => {
    const engine = fakeEngine();
    const { call, requests } = await connect({
      engine,
      routes: {
        ...nothingOngoing,
        "GET /api/cloud-eval": {
          depth: 60,
          pvs: [
            { moves: "e7e5 g1f3 b8c6", cp: 22 },
            { moves: "c7c6 d2d4", mate: -5 },
          ],
        },
      },
    });
    const evaluation = await call("evaluate_position", { moves: ["e4"], lines: 2 });
    expect(evaluation).toMatchObject({
      source: "Lichess cloud",
      depth: 60,
      turn: "black",
      lines: [
        { evaluation: "+0.22", line: "e5 Nf3 Nc6" },
        { evaluation: "#-5", line: "c6 d4" },
      ],
    });
    expect(requests.at(-1)?.url.searchParams.get("multiPv")).toBe("2");
    expect(engine.analyse).not.toHaveBeenCalled();
  });

  it("falls back to the engine", async () => {
    const { call } = await connect({ engine: fakeEngine(), routes: nothingOngoing });
    expect(await call("evaluate_position")).toMatchObject({
      source: "Fake engine",
      lines: [{ evaluation: "+0.30", line: "e4 c5" }],
    });
  });

  it("says what to do when nothing can evaluate the position", async () => {
    const { call } = await connect({ routes: nothingOngoing });
    await expect(call("evaluate_position")).rejects.toThrow("https://lichess.org/analysis/");
  });

  it("passes on an outage instead of falling back", async () => {
    const { call } = await connect({
      engine: fakeEngine(),
      routes: { ...nothingOngoing, "GET /api/cloud-eval": () => new Response("", { status: 502 }) },
    });
    await expect(call("evaluate_position")).rejects.toThrow("unavailable");
  });

  it("asks the tablebase about endgames, from the mover's point of view", async () => {
    const { call } = await connect({
      routes: {
        ...nothingOngoing,
        "GET /standard": {
          category: "win",
          dtm: 17,
          moves: [
            { san: "h8=Q+", category: "loss", dtm: -16 },
            { san: "Kg8", category: "draw", dtm: 0 },
            { san: "Kf6", category: "blessed-loss", dtm: null },
          ],
        },
      },
    });
    const evaluation = await call("evaluate_position", { fen: "4k3/6KP/8/8/8/8/7p/8 w - - 0 1" });
    expect(evaluation).toMatchObject({
      source: "endgame tablebase",
      result: "win",
      pliesToMate: 17,
      moves: [
        { move: "h8=Q+", result: "win", pliesToMate: 16 },
        { move: "Kg8", result: "draw" },
        { move: "Kf6", result: "cursed-win" },
      ],
    });
  });

  it("falls back to the cloud when the tablebase refuses a position", async () => {
    const { call } = await connect({
      routes: {
        ...nothingOngoing,
        "GET /standard": () => new Response("bad request", { status: 400 }),
        "GET /api/cloud-eval": {
          depth: 20,
          pvs: [{ moves: "e7e5", cp: 20 }],
        },
      },
    });
    const evaluation = await call("evaluate_position", {
      fen: "4k3/6KP/8/8/8/8/7p/8 w - - 0 1",
    });
    expect(evaluation.source).toBe("Lichess cloud");
  });

  it("recognises a finished game without asking anyone", async () => {
    const { call, requests } = await connect({});
    const mate = await call("evaluate_position", { moves: ["f3", "e5", "g4", "Qh4#"] });
    expect(mate.result).toBe("checkmate");
    expect(requests).toHaveLength(0);
  });

  it("explains an illegal move", async () => {
    const { call } = await connect({});
    await expect(call("evaluate_position", { moves: ["e5"] })).rejects.toThrow("Illegal move e5");
  });
});

describe("fair play", () => {
  const playing = {
    gameId: "abcdefgh",
    color: "white",
    fen: START.replace("w KQkq - 0 1", "w"),
    isMyTurn: true,
    opponent: { username: "Bob" },
    rated: true,
    speed: "blitz",
  };

  it.each(["evaluate_position", "explore_openings"])(
    "%s refuses a position from an ongoing game",
    async (tool) => {
      const engine = fakeEngine();
      const { call, requests } = await connect({
        engine,
        routes: { "GET /api/account/playing": { nowPlaying: [playing] } },
      });
      await expect(call(tool, { fen: START })).rejects.toThrow("fair play");
      expect(requests).toHaveLength(1);
      expect(engine.analyse).not.toHaveBeenCalled();
    },
  );

  it("does not analyse a game that is still being played", async () => {
    const { call } = await connect({
      routes: { "GET /game/export/abcdefgh": { ...analysedGame, status: "started" } },
    });
    await expect(call("analyze_game", { game: "abcdefgh" })).rejects.toThrow("still being played");
  });
});

it("explore_openings turns counts into percentages", async () => {
  const { call, requests } = await connect({
    routes: {
      ...nothingOngoing,
      "GET /lichess": {
        white: 60,
        draws: 10,
        black: 30,
        opening: null,
        moves: [{ san: "e4", averageRating: 1800, white: 1, draws: 1, black: 1 }],
      },
    },
  });
  const explored = await call("explore_openings", {
    database: "lichess",
    speeds: ["blitz", "rapid"],
    since: "2024-01",
    until: "2024",
  });
  expect(explored).toEqual({
    fen: START,
    games: 100,
    whiteWins: 60,
    draws: 10,
    blackWins: 30,
    moves: [
      { move: "e4", games: 3, whiteWins: 33.3, draws: 33.3, blackWins: 33.3, averageRating: 1800 },
    ],
  });
  const params = requests.at(-1)?.url.searchParams;
  expect(params?.get("speeds")).toBe("blitz,rapid");
  expect(params?.get("since")).toBe("2024-01");
  expect(params?.get("until")).toBe("2024");
});

it("explore_openings rejects an invalid date", async () => {
  const { call, requests } = await connect({});
  await expect(call("explore_openings", { since: "2024-13" })).rejects.toThrow();
  expect(requests).toHaveLength(0);
});

describe("analyze_game", () => {
  it("reports what Lichess found", async () => {
    const { call } = await connect({ routes: { "GET /game/export/abcdefgh": analysedGame } });
    const review = await call("analyze_game", { game: "abcdefgh" });
    const { white, black } = analysedGame.players;

    expect(review.source).toBe("Lichess");
    expect(review.accuracy.white).toMatchObject({
      inaccuracies: white.analysis.inaccuracy,
      mistakes: white.analysis.mistake,
      blunders: white.analysis.blunder,
    });
    expect(review.accuracy.black).toMatchObject({
      inaccuracies: black.analysis.inaccuracy,
      mistakes: black.analysis.mistake,
      blunders: black.analysis.blunder,
    });
    expect(review.keyMoments[0]).toEqual({
      move: "4... Bg4",
      judgment: "blunder",
      evaluation: { before: "+0.13", after: "+2.05" },
      better: "Nf6 Re1 Bg4 h3 Bxf3 Qxf3",
    });
  });

  it.each([
    ["missing", undefined],
    ["empty", []],
  ])("evaluates every position itself when Lichess analysis is %s", async (_, analysis) => {
    const engine = fakeEngine();
    const game = { ...analysedGame, analysis, moves: "f3 e5 g4 Qh4#" };
    const { call } = await connect({ engine, routes: { "GET /game/export/abcdefgh": game } });
    const review = await call("analyze_game", { game: "abcdefgh" });
    expect(review.source).toBe("Fake engine");
    // The final position is checkmate and needs no engine.
    expect(engine.analyse).toHaveBeenCalledTimes(4);
    expect(review.keyMoments).toHaveLength(0);
  });

  it("includes the checkmate that stored analysis leaves out", async () => {
    const game = {
      ...analysedGame,
      moves: "f3 e5 g4 Qh4#",
      analysis: [{ eval: -10 }, { eval: 0 }, { mate: -1, judgment: { name: "Blunder" } }],
    };
    const { call } = await connect({ routes: { "GET /game/export/abcdefgh": game } });
    const review = await call("analyze_game", { game: "abcdefgh" });
    expect(review.accuracy.black.accuracy).toBeGreaterThan(95);
    expect(review.keyMoments).toMatchObject([{ move: "2. g4", judgment: "blunder" }]);
  });

  it.each([
    ["without analysis or an engine", { analysis: undefined }, "no computer analysis"],
    ["of a variant", { variant: "atomic" }, "atomic"],
  ])("explains why it can't review a game %s", async (_, change, message) => {
    const game = { ...analysedGame, ...change };
    const { call } = await connect({ routes: { "GET /game/export/abcdefgh": game } });
    await expect(call("analyze_game", { game: "abcdefgh" })).rejects.toThrow(message);
  });
});
