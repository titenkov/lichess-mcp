import { describe, expect, it } from "vitest";
import { parseGameId } from "../../src/lichess/game.ts";
import analysedGame from "../fixtures/analysed-game.json" with { type: "json" };
import { connect, ndjson } from "../support.ts";

describe("list_games", () => {
  it("passes the filters on and tells the story from the player's side", async () => {
    const aborted = { ...analysedGame, id: "zzzzzzzz", status: "aborted", winner: undefined };
    const versusComputer = {
      ...analysedGame,
      winner: undefined,
      status: "stalemate",
      players: { white: { aiLevel: 3 }, black: analysedGame.players.black },
    };
    const { call, requests } = await connect({
      routes: {
        "GET /api/games/user/black-player": () => ndjson(analysedGame, aborted, versusComputer),
      },
    });

    const { games } = await call("list_games", {
      username: "black-player",
      max: 3,
      since: "2026-01-01",
      perf: "rapid",
      opponent: "white-player",
    });

    expect(Object.fromEntries(requests[0]?.url.searchParams ?? [])).toEqual({
      max: "4",
      since: String(Date.UTC(2026, 0, 1)),
      perfType: "rapid",
      vs: "white-player",
      moves: "false",
      opening: "true",
      accuracy: "true",
    });
    expect(games[0]).toEqual({
      id: "abcdefgh",
      url: "https://lichess.org/abcdefgh",
      playedAt: "2026-12-24T11:41:27.086Z",
      speed: "rapid",
      timeControl: "10+0",
      rated: true,
      white: "White-Player (1698)",
      black: "Black-Player (1833)",
      result: "0-1",
      status: "resign",
      opening: "B30 Sicilian Defense: Old Sicilian",
      outcome: "won",
      accuracy: 83,
    });
    expect(games[1]).toMatchObject({ result: "*", outcome: "none" });
    expect(games[2]).toMatchObject({
      white: "Stockfish level 3",
      result: "1/2-1/2",
      outcome: "drawn",
    });
  });
});

it("list_games says when there are more games than the limit", async () => {
  const { call } = await connect({
    routes: {
      "GET /api/games/user/black-player": () => ndjson(analysedGame, analysedGame),
    },
  });
  const listed = await call("list_games", { username: "black-player", max: 1 });
  expect(listed.games).toHaveLength(1);
  expect(listed.truncated).toBe(true);
});

describe("get_game", () => {
  it("returns the PGN for a link", async () => {
    const { call } = await connect({
      routes: { "GET /game/export/abcdefgh": new Response("1. e4 *") },
    });
    expect(await call("get_game", { game: "https://lichess.org/abcdefgh/black#12" })).toBe(
      "1. e4 *",
    );
  });

  it("rejects something that is not a game", async () => {
    const { call, requests } = await connect({});
    await expect(call("get_game", { game: "../api" })).rejects.toThrow("not a Lichess game");
    expect(requests).toHaveLength(0);
  });
});

it("list_ongoing_games lists the account's games", async () => {
  const { call } = await connect({
    routes: {
      "GET /api/account/playing": {
        nowPlaying: [
          {
            gameId: "abcdefgh",
            color: "black",
            fen: "8/8/8/8/8/8/8/8",
            isMyTurn: true,
            opponent: { id: "bob", username: "Bob", rating: 1500 },
            rated: false,
            speed: "rapid",
          },
        ],
      },
    },
  });
  const { games } = await call("list_ongoing_games");
  expect(games[0]).toMatchObject({ id: "abcdefgh", opponent: "Bob", isMyTurn: true });
});

it.each([
  ["abcdefgh", "abcdefgh"],
  ["abcdefghIJKL", "abcdefgh"],
  ["lichess.org/abcdefgh", "abcdefgh"],
  ["https://lichess.org/abcdefghIJKL?x=1", "abcdefgh"],
  ["https://example.com/abcdefgh", undefined],
  ["abc", undefined],
])("parseGameId(%s)", (text, id) => {
  expect(parseGameId(text)).toBe(id);
});
