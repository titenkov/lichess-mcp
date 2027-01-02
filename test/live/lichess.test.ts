import { describe, expect, it } from "vitest";
import { LichessClient } from "../../src/lichess/client.ts";
import { connect } from "../support.ts";

/**
 * Calls the real API, because mocks can't tell when Lichess changes. Tests that need an account
 * only run with LICHESS_TOKEN set. Nothing here writes.
 */
const token = process.env.LICHESS_TOKEN || undefined;
const PLAYER = "thibault";
const ENDGAME = "4k3/6KP/8/8/8/8/7p/8 w - - 0 1";

const { call } = await connect({ lichess: new LichessClient({ token }) });

describe("public data", () => {
  it("get_profile", async () => {
    const profile = await call("get_profile", { username: PLAYER });
    expect(profile.ratings.blitz.rating).toBeGreaterThan(600);
  });

  it("get_performance", async () => {
    const stats = await call("get_performance", { username: PLAYER, perf: "blitz" });
    expect(stats.games.all).toBeGreaterThan(1000);
  });

  it("get_rating_history", async () => {
    const history = await call("get_rating_history", { username: PLAYER, perf: "kingOfTheHill" });
    expect(history.points.length).toBeGreaterThan(0);
  });

  it("list_games, get_game and analyze_game", async () => {
    const { games } = await call("list_games", {
      username: PLAYER,
      max: 2,
      analysed: true,
      perf: "blitz",
    });
    expect(games).toHaveLength(2);
    expect(await call("get_game", { game: games[0].url })).toContain("[%eval");

    const review = await call("analyze_game", { game: games[0].id });
    expect(review.source).toBe("Lichess");
    const accuracies = [review.accuracy.white.accuracy, review.accuracy.black.accuracy];
    // Lichess works with more precise evaluations than it publishes.
    const closest = Math.min(...accuracies.map((value) => Math.abs(value - games[0].accuracy)));
    expect(closest).toBeLessThanOrEqual(3);
  });

  it("find_mistakes", async () => {
    const found = await call("find_mistakes", { username: PLAYER, games: 10 });
    expect(found.gamesReviewed).toBeGreaterThan(0);
    expect(found.exercises[0].solution.length).toBeGreaterThan(0);
    expect(Object.keys(found.patterns.byPhase).length).toBeGreaterThan(1);
  });

  it("evaluate_position from the cloud and the tablebase", async () => {
    const opening = await call("evaluate_position", { moves: ["e4", "e5"] });
    expect(opening.source).toBe("Lichess cloud");
    const endgame = await call("evaluate_position", { fen: ENDGAME });
    expect(endgame).toMatchObject({ source: "endgame tablebase", result: "win" });
    expect(endgame.moves[0]).toMatchObject({ move: "h8=Q+", result: "win" });
  });

  it("explore_openings in the masters database", async () => {
    const explored = await call("explore_openings", { moves: ["e4", "c5"] });
    expect(explored.opening).toContain("Sicilian");
    expect(explored.moves[0].games).toBeGreaterThan(1000);
  });

  it("list_studies and get_study", async () => {
    const { studies } = await call("list_studies", { username: PLAYER, max: 1 });
    expect(await call("get_study", { study: studies[0].url })).toContain("[Event");
  });

  it("get_puzzle and get_crosstable", async () => {
    const puzzle = await call("get_puzzle");
    expect(puzzle.fen).toBeTruthy();
    expect(puzzle.solution).toBeUndefined();
    const table = await call("get_crosstable", { player1: PLAYER, player2: "DrNykterstein" });
    expect(table.games).toBeTypeOf("number");
  });
});

describe.skipIf(!token)("the connected account", () => {
  it("answers the read-only tools", async () => {
    await call("get_profile");
    await call("list_ongoing_games");
    await call("explore_openings", { database: "lichess", speeds: ["blitz"] });
  });
});
