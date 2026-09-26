import { execFileSync } from "node:child_process";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { afterAll, beforeAll, expect, it } from "vitest";
import pkg from "../package.json" with { type: "json" };

const client = new Client({ name: "test", version: "0" });

beforeAll(async () => {
  execFileSync("npx", ["tsdown", "--logLevel", "error"]);
  await client.connect(
    new StdioClientTransport({ command: process.execPath, args: [pkg.bin["lichess-mcp"]] }),
  );
}, 30_000);
afterAll(() => client.close());

it("serves the read-only tools over stdio when there is no token", async () => {
  expect(client.getServerVersion()).toMatchObject({ name: "lichess-mcp", version: pkg.version });
  const { tools } = await client.listTools();
  expect(tools.length).toBeGreaterThan(0);
  expect(tools.every((tool) => tool.annotations?.readOnlyHint)).toBe(true);
});
