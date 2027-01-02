import assert from "node:assert/strict";
import { execSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, before, describe, it } from "node:test";

/**
 * Installs the packed package with npm and uses it like an MCP client does. This runs on Node's own
 * test runner and installs its own client, so CI can run it without the development dependencies.
 * `pnpm package` has to come first.
 */
const root = resolve(import.meta.dirname, "../..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const fakeLichess = new URL("./fake-lichess.mjs", import.meta.url).href;
const dir = mkdtempSync(join(tmpdir(), "lichess-mcp-"));

before(() => {
  const tarball = join(root, "build", `titenkov-lichess-mcp-${pkg.version}.tgz`);
  const client = `@modelcontextprotocol/client@${pkg.devDependencies["@modelcontextprotocol/client"]}`;
  writeFileSync(join(dir, "package.json"), "{}");
  run(`npm install --no-audit --no-fund "${tarball}" "${client}"`, dir);
});
after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));

describe("without a token", () => {
  const server = connect();

  it("introduces itself with the version of the package", () => {
    const { name, version } = server.client.getServerVersion() ?? {};
    assert.deepEqual({ name, version }, { name: "lichess-mcp", version: pkg.version });
  });

  it("offers only tools that read", async () => {
    const { tools } = await server.client.listTools();
    assert.ok(tools.length > 0);
    assert.ok(tools.every((tool) => tool.annotations?.readOnlyHint));
  });

  it("evaluates a position with the bundled Stockfish", async () => {
    const { source, lines } = await server.call("evaluate_position", {
      moves: ["f3", "e5", "g4"],
      lines: 1,
    });
    assert.match(source, /Stockfish/);
    assert.deepEqual(lines, [{ evaluation: "#-1", line: "Qh4#" }]);
  });
});

describe("with a token", () => {
  const server = connect({ LICHESS_TOKEN: "lip_test" });

  it("uses the account and offers the tools that write", async () => {
    const { tools } = await server.client.listTools();
    assert.ok(tools.some((tool) => tool.name === "create_training_study"));
    assert.equal((await server.call("get_profile")).username, "Ann");
  });

  it("reviews a game Lichess has not analysed", async () => {
    const { source, keyMoments } = await server.call("analyze_game", { game: "abcd1234" });
    assert.match(source, /Stockfish/);
    const { move, judgment } = keyMoments.at(-1);
    assert.deepEqual({ move, judgment }, { move: "3... Nf6", judgment: "blunder" });
  });
});

it("stops when the client goes away", { timeout: 10_000 }, async () => {
  const cli = join(dir, "node_modules", pkg.name, pkg.bin["lichess-mcp"]);
  const server = spawn(process.execPath, ["--import", fakeLichess, cli]);
  const send = (message: object) =>
    server.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
  send({
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "e2e", version: "0" },
    },
  });
  await once(server.stdout, "data");
  send({ method: "notifications/initialized" });
  // Starts the engine, which must not keep the process alive.
  send({
    id: 2,
    method: "tools/call",
    params: { name: "evaluate_position", arguments: { moves: ["e4"] } },
  });
  await once(server.stdout, "data");

  server.stdin.end();
  const [code] = await once(server, "exit");
  assert.equal(code, 0);
});

/** Starts the installed command before the tests of a block and stops it after them. */
function connect(env: Record<string, string> = {}) {
  let client: import("@modelcontextprotocol/client").Client;

  before(async () => {
    const require = createRequire(join(dir, "package.json"));
    const { Client } = require("@modelcontextprotocol/client");
    const { StdioClientTransport } = require("@modelcontextprotocol/client/stdio");
    client = new Client({ name: "e2e", version: "0" });
    await client.connect(
      new StdioClientTransport({
        command: "npx",
        args: ["--no-install", "lichess-mcp"],
        cwd: dir,
        env: { ...process.env, NODE_OPTIONS: `--import ${fakeLichess}`, LICHESS_TOKEN: "", ...env },
      }),
    );
  });
  after(() => client.close());

  return {
    get client() {
      return client;
    },
    // biome-ignore lint/suspicious/noExplicitAny: the shape depends on the tool
    async call(name: string, args: Record<string, unknown> = {}): Promise<any> {
      const { content, isError } = await client.callTool({ name, arguments: args });
      const [block] = content as { text: string }[];
      assert.ok(!isError, block?.text);
      return JSON.parse(block?.text ?? "");
    },
  };
}

function run(command: string, cwd: string): void {
  // npm is a script on Windows, so it needs a shell.
  execSync(command, { cwd, stdio: ["ignore", "ignore", "inherit"] });
}
