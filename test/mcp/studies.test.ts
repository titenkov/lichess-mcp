import { expect, it } from "vitest";
import { connect, ndjson } from "../support.ts";

it("list_studies links to every study", async () => {
  const { call } = await connect({
    routes: {
      "GET /api/account": { username: "Ann" },
      "GET /api/study/by/Ann": ndjson({ id: "abcdefgh", name: "Endgames", updatedAt: 0 }),
    },
  });
  const { studies } = await call("list_studies");
  expect(studies).toEqual([
    {
      id: "abcdefgh",
      name: "Endgames",
      url: "https://lichess.org/study/abcdefgh",
      updatedAt: "1970-01-01T00:00:00.000Z",
    },
  ]);
});

it.each([
  ["abcdefgh", "/api/study/abcdefgh.pgn"],
  ["https://lichess.org/study/abcdefgh/ijklmnop#5", "/api/study/abcdefgh/ijklmnop.pgn"],
])("get_study(%s)", async (study, pathname) => {
  const { call } = await connect({ routes: { [`GET ${pathname}`]: new Response("1. e4 *") } });
  expect(await call("get_study", { study })).toBe("1. e4 *");
});

it("get_study cuts off huge studies and rejects other links", async () => {
  const { call } = await connect({
    routes: { "GET /api/study/abcdefgh.pgn": new Response("x".repeat(100_000)) },
  });
  expect((await call("get_study", { study: "abcdefgh" })).length).toBeLessThan(61_000);
  await expect(call("get_study", { study: "https://lichess.org/abc" })).rejects.toThrow("study");
});
