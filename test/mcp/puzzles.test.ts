import { expect, it } from "vitest";
import { connect } from "../support.ts";

const MATE_FEN = "6k1/5ppp/8/8/8/8/8/K3R3 w - - 0 1";

const daily = {
  game: { pgn: "" },
  puzzle: {
    id: "7xTqf",
    initialPly: 0,
    plays: 100,
    rating: 1800,
    fen: MATE_FEN,
    lastMove: "a1a2",
    solution: ["e1e8"],
    themes: ["mateIn1"],
  },
};

it("get_puzzle hides the solution and themes of the daily puzzle", async () => {
  const { call, requests } = await connect({
    routes: { "GET /api/puzzle/daily": daily },
  });
  expect(await call("get_puzzle")).toEqual({
    id: "7xTqf",
    url: "https://lichess.org/training/7xTqf",
    rating: 1800,
    plays: 100,
    fen: MATE_FEN,
    turn: "white",
    lastMove: "a1a2",
  });
  expect(requests[0]?.url.pathname).toBe("/api/puzzle/daily");
});

it("get_puzzle reveals the solution in SAN when asked", async () => {
  const { call } = await connect({
    routes: { "GET /api/puzzle/7xTqf": daily },
  });
  expect(
    await call("get_puzzle", { puzzle: "https://lichess.org/training/7xTqf", reveal: true }),
  ).toMatchObject({
    themes: ["mateIn1"],
    solution: ["Re8#"],
  });
});

it("get_puzzle asks for a fresh puzzle with filters", async () => {
  const { call, requests } = await connect({
    routes: { "GET /api/puzzle/next": daily },
  });
  await call("get_puzzle", {
    fresh: true,
    theme: "mateIn1",
    difficulty: "harder",
    color: "white",
  });
  expect(requests[0]?.url.pathname).toBe("/api/puzzle/next");
  expect(Object.fromEntries(requests[0]?.url.searchParams ?? [])).toEqual({
    angle: "mateIn1",
    difficulty: "harder",
    color: "white",
  });
});

it("get_puzzle works from the PGN when the position is not included", async () => {
  const { call } = await connect({
    routes: {
      "GET /api/puzzle/abcde": {
        ...daily,
        game: { pgn: "1. e4 e5 *" },
        puzzle: {
          ...daily.puzzle,
          id: "abcde",
          initialPly: 1,
          fen: undefined,
          solution: ["e7e5"],
          themes: [],
        },
      },
    },
  });
  expect(await call("get_puzzle", { puzzle: "abcde", reveal: true })).toMatchObject({
    fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
    turn: "black",
    solution: ["e5"],
  });
});

it("get_puzzle rejects an invalid link and conflicting options", async () => {
  const { call, requests } = await connect({});
  await expect(call("get_puzzle", { puzzle: "https://lichess.org/abc" })).rejects.toThrow(
    "not a Lichess puzzle",
  );
  await expect(call("get_puzzle", { puzzle: "7xTqf", fresh: true })).rejects.toThrow("not both");
  expect(requests).toHaveLength(0);
});

it("get_puzzle_dashboard summarises the account's puzzles by theme", async () => {
  const performance = {
    firstWins: 3,
    nb: 10,
    performance: 1850,
    puzzleRatingAvg: 1800,
    replayWins: 2,
  };
  const { call, requests } = await connect({
    routes: {
      "GET /api/puzzle/dashboard/30": {
        days: 30,
        global: performance,
        themes: {
          fork: { theme: "fork", results: { ...performance, nb: 4 } },
          mate: { theme: "mate", results: { ...performance, nb: 6 } },
        },
      },
    },
  });
  expect(await call("get_puzzle_dashboard")).toEqual({
    days: 30,
    overall: performance,
    themes: [
      { theme: "mate", ...performance, nb: 6 },
      { theme: "fork", ...performance, nb: 4 },
    ],
  });
  expect(requests[0]?.url.pathname).toBe("/api/puzzle/dashboard/30");
});
