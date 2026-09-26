import { describe, expect, it } from "vitest";
import { connect } from "../support.ts";

const user = {
  username: "Ann",
  createdAt: 0,
  perfs: {
    blitz: { games: 10, rating: 1700, rd: 50, prog: -5 },
    rapid: { games: 0, rating: 1500, rd: 500, prog: 0, prov: true },
    storm: { runs: 4, score: 30 },
  },
  playTime: { total: 7200, tv: 0 },
};

describe("get_profile", () => {
  it("shows the connected account, with only the ratings that mean something", async () => {
    const { call } = await connect({ routes: { "GET /api/account": user } });
    expect(await call("get_profile")).toEqual({
      username: "Ann",
      url: "https://lichess.org/@/Ann",
      createdAt: "1970-01-01T00:00:00.000Z",
      hoursPlayed: 2,
      ratings: { blitz: { rating: 1700, games: 10, recentProgress: -5 } },
    });
  });

  it("explains an unknown player", async () => {
    const { call } = await connect({});
    await expect(call("get_profile", { username: "nobody" })).rejects.toThrow("nothing at this");
  });
});

it("get_performance summarises one time control", async () => {
  const { call } = await connect({
    routes: {
      "GET /api/user/ann/perf/blitz": {
        perf: { glicko: { rating: 1777.4, deviation: 47 }, nb: 12, progress: 10 },
        rank: null,
        percentile: 78.7,
        stat: {
          highest: { int: 1970, at: "2022-02-23T13:44:54.633Z", gameId: "x" },
          count: { all: 12, rated: 11, win: 6, loss: 5, draw: 1, opAvg: 1707.9 },
        },
      },
    },
  });
  expect(await call("get_performance", { username: "ann", perf: "blitz" })).toMatchObject({
    rating: 1777,
    percentile: 78.7,
    highest: { rating: 1970, on: "2022-02-23" },
    results: { wins: 6, losses: 5, draws: 1 },
  });
});

it("get_rating_history finds the perf by display name and counts months from one", async () => {
  const { call } = await connect({
    routes: {
      "GET /api/account": user,
      "GET /api/user/Ann/rating-history": [
        { name: "Blitz", points: [[2025, 0, 1, 1]] },
        {
          name: "King of the Hill",
          points: [
            [2025, 11, 31, 1500],
            [2026, 0, 2, 1550],
          ],
        },
      ],
    },
  });
  expect(await call("get_rating_history", { perf: "kingOfTheHill", since: "2026-01-01" })).toEqual({
    username: "Ann",
    perf: "kingOfTheHill",
    points: [["2026-01-02", 1550]],
  });
});
