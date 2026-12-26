#!/usr/bin/env node
import { fileURLToPath } from "node:url";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { Stockfish } from "./engine/stockfish.ts";
import { LichessClient } from "./lichess/client.ts";
import { createServer } from "./mcp/server.ts";

// Desktop apps may pass on their "${...}" placeholder when the user left the token out.
const token = process.env.LICHESS_TOKEN?.trim().replace(/^\$\{.*\}$/, "");
const lichess = new LichessClient({ token: token || undefined });
// The build puts the engine next to this file.
const engine = new Stockfish(fileURLToPath(new URL("./stockfish/stockfish.cjs", import.meta.url)));

serveStdio(() => createServer({ lichess, engine, allowWrites: lichess.authenticated }), {
  onerror: (error) => console.error(error),
});

process.stdin.on("end", () => engine.close());
