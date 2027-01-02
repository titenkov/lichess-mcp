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

it("list_studies says when there are more studies than the limit", async () => {
  const { call } = await connect({
    routes: {
      "GET /api/account": { username: "Ann" },
      "GET /api/study/by/Ann": ndjson(
        { id: "abcdefgh", name: "One", updatedAt: 0 },
        { id: "ijklmnop", name: "Two", updatedAt: 0 },
      ),
    },
  });
  const listed = await call("list_studies", { max: 1 });
  expect(listed.studies).toHaveLength(1);
  expect(listed.truncated).toBe(true);
});

it("list_studies can list studies the connected account contributes to", async () => {
  const { call, requests } = await connect({
    routes: {
      "GET /api/account": { username: "Ann" },
      "GET /api/study/member": ndjson({ id: "ijklmnop", name: "Shared", updatedAt: 0 }),
    },
  });
  const { username, studies } = await call("list_studies", { role: "contributing" });
  expect(username).toBe("Ann");
  expect(studies[0]).toMatchObject({ id: "ijklmnop", name: "Shared" });
  expect(requests.at(-1)?.url.pathname).toBe("/api/study/member");
});

it("list_studies rejects contributing studies for another player", async () => {
  const { call, requests } = await connect({});
  await expect(call("list_studies", { username: "Bob", role: "contributing" })).rejects.toThrow(
    "connected account",
  );
  expect(requests).toHaveLength(0);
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
