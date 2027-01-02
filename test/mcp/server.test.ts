import { describe, expect, it, vi } from "vitest";
import { LichessClient } from "../../src/lichess/client.ts";
import { connect } from "../support.ts";

const WRITES = ["create_training_study"];

describe("server", () => {
  it("offers a small set of tools and marks the ones that write", async () => {
    const { client } = await connect({});
    const { tools } = await client.listTools();
    const writes = tools.filter((tool) => !tool.annotations?.readOnlyHint).map(({ name }) => name);
    expect(writes.sort()).toEqual(WRITES);
    const destructive = tools.filter((tool) => tool.annotations?.destructiveHint);
    expect(destructive.map(({ name }) => name)).toEqual(["set_following"]);
    expect(tools.length).toBeLessThanOrEqual(20);
    // Every tool costs context in every conversation.
    expect(JSON.stringify(tools).length).toBeLessThan(16_000);
  });

  it("leaves the writing tools out when writes are not allowed", async () => {
    const { client } = await connect({ allowWrites: false });
    const names = (await client.listTools()).tools.map(({ name }) => name);
    for (const name of WRITES) expect(names).not.toContain(name);
  });

  it("offers prompts, which only mention saving when that is possible", async () => {
    const ask = async (allowWrites: boolean) => {
      const { client } = await connect({ allowWrites });
      const { messages } = await client.getPrompt({
        name: "train_on_my_mistakes",
        arguments: { perf: "blitz" },
      });
      return JSON.stringify(messages);
    };
    expect(await ask(true)).toMatch(/in blitz.*save the exercises/);
    expect(await ask(false)).not.toContain("save the exercises");
  });

  it("rejects an unknown time control for a prompt", async () => {
    const { client } = await connect({});
    await expect(
      client.getPrompt({ name: "review_last_loss", arguments: { perf: "nonsense" } }),
    ).rejects.toThrow();
  });

  it("keeps the details of a bug out of the conversation", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const lichess = new LichessClient();
    lichess.json = () => Promise.reject(new Error("secret detail"));
    const { call } = await connect({ lichess });
    await expect(call("get_profile")).rejects.toThrow("Something went wrong");
    expect(log).toHaveBeenCalledOnce();
  });
});
