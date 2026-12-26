import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { it } from "node:test";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

const root = resolve(import.meta.dirname, "../..");

it("starts from the desktop extension the way its manifest says", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "lichess-mcpb-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  execSync(`npx --no-install mcpb unpack build/lichess-mcp.mcpb "${dir}"`, { cwd: root });
  const { version, server } = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
  const { command, args, env } = server.mcp_config;

  const client = new Client({ name: "e2e", version: "0" });
  t.after(() => client.close());
  await client.connect(
    new StdioClientTransport({
      command,
      args: args.map((arg: string) => arg.replace(/\$\{__dirname\}/, dir)),
      // The token's placeholder stays as it is, like for a user who left the field empty.
      env: { ...process.env, ...env },
    }),
  );
  assert.equal(client.getServerVersion()?.version, version);
  const { tools } = await client.listTools();
  assert.ok(tools.every((tool) => tool.annotations?.readOnlyHint));
});
