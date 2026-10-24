import { expect, it } from "vitest";
import { connect, ndjson } from "../support.ts";

it("list_following lists players", async () => {
  const { call } = await connect({
    routes: { "GET /api/rel/following": ndjson({ username: "Bob", title: "GM", seenAt: 0 }) },
  });
  expect(await call("list_following")).toEqual({
    players: [{ username: "Bob", title: "GM", lastSeenAt: "1970-01-01T00:00:00.000Z" }],
  });
});

it.each([
  [true, "follow"],
  [false, "unfollow"],
])("set_following(%s) posts to %s", async (following, action) => {
  const { call, requests } = await connect({
    routes: { [`POST /api/rel/${action}/bob`]: { ok: true } },
  });
  expect(await call("set_following", { username: "bob", following })).toEqual({
    username: "bob",
    following,
  });
  expect(requests).toHaveLength(1);
});

it("reads and writes notes", async () => {
  const { call, requests } = await connect({
    routes: {
      "GET /api/user/bob/note": [{ from: {}, to: {}, text: "Plays the London", date: 0 }],
      "POST /api/user/bob/note": { ok: true },
    },
  });
  await call("add_player_note", { username: "bob", text: "Plays the London" });
  expect(requests[0]?.body).toBe("text=Plays+the+London");
  expect((await call("get_player_notes", { username: "bob" })).notes).toEqual([
    { text: "Plays the London", writtenAt: "1970-01-01T00:00:00.000Z" },
  ]);
});
