import { describe, expect, it, vi } from "vitest";
import type { Engine } from "../../src/engine/engine.ts";
import analysedGame from "../fixtures/analysed-game.json" with { type: "json" };
import { connect, ndjson } from "../support.ts";

const GAMES = "GET /api/games/user/black-player";
const unanalysed = { ...analysedGame, id: "unanalys", moves: "e4 e5", analysis: undefined };

describe("find_mistakes", () => {
  it("sums up what goes wrong and turns the worst moments into exercises", async () => {
    const plies = analysedGame.moves.split(" ").length;
    const game = {
      ...analysedGame,
      division: { middle: 6, end: 60 },
      clocks: Array.from({ length: plies }, (_, ply) => (ply < 6 ? 59_000 : 3_000)),
    };
    const { call, requests } = await connect({ routes: { [GAMES]: () => ndjson(game) } });
    const found = await call("find_mistakes", { username: "black-player", exercises: 20 });

    expect(requests[0]?.url.searchParams.get("analysed")).toBe("true");
    expect(found.gamesReviewed).toBe(1);
    expect(found.patterns.byColor).toEqual({ black: { mistakes: found.mistakes, games: 1 } });
    expect(found.patterns.byOpening).toEqual({
      "Sicilian Defense": { mistakes: found.mistakes, games: 1 },
    });

    const first = found.exercises.find(({ played }: { played: string }) => played === "4... Bg4");
    expect(first).toMatchObject({
      game: "https://lichess.org/abcdefgh/black#7",
      judgment: "blunder",
      evaluation: { before: "+0.13", after: "+2.05" },
      phase: "middlegame",
      secondsLeft: 590,
      solution: ["Nf6"],
    });
    expect(first.fen).toContain(" b ");
    // Only this player's moves count, not the opponent's.
    expect(found.exercises.every(({ fen }: { fen: string }) => fen.includes(" b "))).toBe(true);
  });

  it("says when there are more games than the limit", async () => {
    const { call } = await connect({
      routes: { [GAMES]: () => ndjson(analysedGame, analysedGame) },
    });
    const found = await call("find_mistakes", { username: "black-player", games: 1 });
    expect(found.gamesReviewed).toBe(1);
    expect(found.truncated).toBe(true);
  });

  it("links fromPosition games by the real ply", async () => {
    const game = {
      ...analysedGame,
      id: "frompos01",
      variant: "fromPosition",
      initialFen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 20",
    };
    const { call } = await connect({ routes: { [GAMES]: () => ndjson(game) } });
    const found = await call("find_mistakes", { username: "black-player", exercises: 20 });
    expect(
      found.exercises.some(
        ({ game }: { game: string }) => game === "https://lichess.org/frompos01/black#7",
      ),
    ).toBe(true);
  });

  it("explains what to do when no game has been analysed", async () => {
    const { call } = await connect({ routes: { [GAMES]: () => ndjson(unanalysed) } });
    await expect(call("find_mistakes", { username: "black-player" })).rejects.toThrow(
      "computer analysis",
    );
  });

  it("analyses the other games with the engine", async () => {
    const analyse = vi.fn(async (fen: string) =>
      fen.includes(" b ")
        ? { depth: 1, lines: [{ score: { cp: 0 }, moves: ["c7c5"] }] }
        : { depth: 1, lines: [{ score: { cp: 500 }, moves: ["d2d4"] }] },
    );
    const { call, requests } = await connect({
      engine: { name: "Fake engine", analyse } satisfies Engine,
      routes: { [GAMES]: () => ndjson(unanalysed) },
    });
    const { exercises } = await call("find_mistakes", { username: "black-player" });
    expect(requests[0]?.url.searchParams.has("analysed")).toBe(false);
    expect(exercises).toMatchObject([{ played: "1... e5", solution: ["c5"] }]);
  });
});

describe("create_training_study", () => {
  const exercises = [
    {
      title: "Find the mate",
      fen: "6k1/5ppp/8/8/8/8/8/K3R3 w - - 0 1",
      solution: ["Re8#"],
    },
  ];
  const importing = { chapters: [{ id: "chapter1" }], error: null };

  it("creates a private study of interactive chapters", async () => {
    const { call, requests } = await connect({
      routes: {
        "POST /api/study": { id: "abcdefgh" },
        "POST /api/study/abcdefgh/import-pgn": importing,
      },
    });
    expect(await call("create_training_study", { name: "My mistakes", exercises })).toEqual({
      url: "https://lichess.org/study/abcdefgh",
      chapters: 1,
    });
    const [created, imported] = requests.map(({ body }) => new URLSearchParams(body));
    expect(created?.get("visibility")).toBe("private");
    expect(imported?.get("mode")).toBe("gamebook");
    expect(imported?.get("pgn")).toContain("1. Re8#");
  });

  it("adds to an existing study", async () => {
    const { call, requests } = await connect({
      routes: { "POST /api/study/abcdefgh/import-pgn": importing },
    });
    const study = "https://lichess.org/study/abcdefgh";
    await call("create_training_study", { name: "My mistakes", study, exercises });
    expect(requests).toHaveLength(1);
  });

  it("creates nothing when a solution is illegal", async () => {
    const { call, requests } = await connect({});
    const wrong = [{ ...exercises[0], solution: ["Re9"] }];
    await expect(
      call("create_training_study", { name: "My mistakes", exercises: wrong }),
    ).rejects.toThrow("Illegal move");
    expect(requests).toHaveLength(0);
  });

  it("links the study when the exercises could not be added", async () => {
    const { call } = await connect({ routes: { "POST /api/study": { id: "abcdefgh" } } });
    await expect(call("create_training_study", { name: "My mistakes", exercises })).rejects.toThrow(
      "Created https://lichess.org/study/abcdefgh",
    );
  });
});
