import { expect, it } from "vitest";
import { connect } from "../support.ts";

it("get_crosstable returns the games and scores between two players", async () => {
  const { call, requests } = await connect({
    routes: {
      "GET /api/crosstable/Ann/Bob": {
        users: { ann: 2.5, bob: 0.5 },
        nbGames: 3,
      },
    },
  });
  expect(await call("get_crosstable", { player1: "Ann", player2: "Bob" })).toEqual({
    players: { ann: 2.5, bob: 0.5 },
    games: 3,
  });
  expect(requests[0]?.url.pathname).toBe("/api/crosstable/Ann/Bob");
});
