import { describe, expect, it } from "vitest";
import { z } from "zod";
import { LichessClient } from "../../src/lichess/client.ts";
import { path } from "../../src/lichess/path.ts";
import { fakeLichess, ndjson } from "../support.ts";

const User = z.object({ id: z.string() });

describe("LichessClient", () => {
  it("identifies itself, sends the token and skips undefined query values", async () => {
    const lichess = fakeLichess({ "GET /api/user/ann": { id: "ann" } });
    const client = new LichessClient({ token: "secret", fetch: lichess.fetch });

    await client.json("/api/user/ann", User, { trophies: true, since: undefined });

    const [request] = lichess.requests;
    expect(request?.url.href).toBe("https://lichess.org/api/user/ann?trophies=true");
    expect(request?.headers.get("authorization")).toBe("Bearer secret");
    expect(request?.headers.get("user-agent")).toMatch(/^lichess-mcp\//);
  });

  it("never sends the token to the tablebase", async () => {
    const lichess = fakeLichess({ "GET /standard": { id: "x" } });
    await new LichessClient({ token: "secret", fetch: lichess.fetch }).tablebase("/standard", User);
    expect(lichess.requests[0]?.headers.has("authorization")).toBe(false);
  });

  it("sends the token to the opening explorer for Lichess games", async () => {
    const lichess = fakeLichess({ "GET /lichess": { id: "x" } });
    await new LichessClient({ token: "secret", fetch: lichess.fetch }).explorer("/lichess", User);
    expect(lichess.requests[0]?.headers.get("authorization")).toBe("Bearer secret");
  });

  it("sends writes as forms", async () => {
    const lichess = fakeLichess({ "POST /api/import": { id: "g" } });
    await new LichessClient({ fetch: lichess.fetch }).post("/api/import", User, { pgn: "1. e4" });
    expect(lichess.requests[0]?.body).toBe("pgn=1.+e4");
  });

  it("makes one request at a time", async () => {
    let active = 0;
    let peak = 0;
    const fetch = async () => {
      peak = Math.max(peak, ++active);
      await new Promise((resolve) => setTimeout(resolve, 1));
      active--;
      return Response.json({ id: "x" });
    };
    const client = new LichessClient({ fetch });
    await Promise.all([1, 2, 3].map(() => client.json("/api/account", User)));
    expect(peak).toBe(1);
  });

  it("stays quiet for a minute after a 429", async () => {
    let now = 0;
    let limited = true;
    const lichess = fakeLichess({
      "GET /api/account": () => (limited ? new Response("", { status: 429 }) : { id: "me" }),
    });
    const client = new LichessClient({ fetch: lichess.fetch, now: () => now });

    await expect(client.json("/api/account", User)).rejects.toMatchObject({ kind: "rate_limited" });
    limited = false;
    now = 59_999;
    await expect(client.json("/api/account", User)).rejects.toMatchObject({ kind: "rate_limited" });
    expect(lichess.requests).toHaveLength(1);

    now = 60_000;
    await expect(client.json("/api/account", User)).resolves.toEqual({ id: "me" });
  });

  it.each([
    [401, "unauthenticated"],
    [403, "forbidden"],
    [404, "not_found"],
    [400, "unexpected"],
    [503, "unavailable"],
  ])("maps HTTP %i to %s without retrying", async (status, kind) => {
    const lichess = fakeLichess({ "POST /api/import": () => new Response("", { status }) });
    const client = new LichessClient({ fetch: lichess.fetch });
    await expect(client.post("/api/import", User)).rejects.toMatchObject({ kind });
    expect(lichess.requests).toHaveLength(1);
  });

  it("passes on the reason Lichess gives in an error body", async () => {
    const lichess = fakeLichess({
      "POST /api/import": () =>
        Response.json({ error: "PGN contains more than one game" }, { status: 400 }),
    });
    const client = new LichessClient({ fetch: lichess.fetch });
    await expect(client.post("/api/import", User)).rejects.toMatchObject({
      kind: "unexpected",
      message: expect.stringContaining("PGN contains more than one game"),
    });
  });

  it("reports network failures and unexpected payloads as errors", async () => {
    const offline = new LichessClient({ fetch: () => Promise.reject(new TypeError("offline")) });
    await expect(offline.json("/x", User)).rejects.toMatchObject({ kind: "unavailable" });

    const lichess = fakeLichess({ "GET /x": { id: 1 } });
    const client = new LichessClient({ fetch: lichess.fetch });
    await expect(client.json("/x", User)).rejects.toMatchObject({ kind: "unexpected" });
  });
});

describe("ndjson", () => {
  it("returns every item of a short stream", async () => {
    const lichess = fakeLichess({ "GET /s": ndjson({ id: "a" }, { id: "b" }) });
    const client = new LichessClient({ fetch: lichess.fetch });
    await expect(client.ndjson("/s", User, 10)).resolves.toEqual([{ id: "a" }, { id: "b" }]);
  });

  it("stops at the limit, even when the stream never ends", async () => {
    let cancelled = false;
    const endless = new ReadableStream<Uint8Array>({
      pull: (controller) => controller.enqueue(new TextEncoder().encode('{"id":"é"}\n{"id":')),
      cancel: () => {
        cancelled = true;
      },
    });
    const client = new LichessClient({ fetch: async () => new Response(endless) });
    await expect(client.ndjson("/s", User, 1)).resolves.toEqual([{ id: "é" }]);
    expect(cancelled).toBe(true);
  });
});

describe("path", () => {
  it("encodes interpolated values", () => {
    expect(path`/api/user/${"../account"}/note`).toBe("/api/user/..%2Faccount/note");
  });
});
